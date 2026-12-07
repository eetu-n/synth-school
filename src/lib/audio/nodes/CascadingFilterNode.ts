import RoutedAudioNode from "$lib/audio/framework/RoutedAudioNode";
import { setSmoothParam } from "$lib/audio/framework/audioParam";
import { FilterResponseAnalyzer } from "$lib/audio/nodes/FilterResponseAnalyzer";

export interface FilterParams {
  cutoff?: number;
  q?: number;
  type?: number | BiquadFilterType;
  slope?: number;
  smooth?: boolean;
}

/**
 * Multi-stage biquad filter node supporting selectable `0` (bypass) or 12, 24, and 48 dB/oct slopes.
 */
export default class CascadingFilterNode extends RoutedAudioNode<AudioNode> {
  public filterNodes: BiquadFilterNode[];
  private inputGain: GainNode;

  private cutoffFreq: number = 500;
  private qValue: number = 1;
  private filtSelect: number = 0; // 0 = LP, 1 = HP, 2 = BP
  private slopeSelect: number = 1; // 0 = bypass, 1 = 12dB, 2 = 24dB, 4 = 48dB
  private filterAnalyzer: FilterResponseAnalyzer;

  constructor(name: string, context: AudioContext, initialSlope = 1) {
    super(name, context, null);

    this.inputGain = context.createGain();
    this.filterNodes = [
      context.createBiquadFilter(),
      context.createBiquadFilter(),
      context.createBiquadFilter(),
      context.createBiquadFilter()
    ];

    // Chain the input buffer and 4 biquads in series internally
    this.inputGain.connect(this.filterNodes[0]);
    for (let i = 0; i < 3; i++) {
      this.filterNodes[i].connect(this.filterNodes[i + 1]);
    }

    this.slopeSelect = Math.max(0, Math.floor(initialSlope));
    this.audioNode = this.activeOutput;
    this.filterAnalyzer = new FilterResponseAnalyzer();

    this.updateParams();
  }

  get activeFilter(): BiquadFilterNode {
    const idx = Math.min(this.slopeSelect - 1, this.filterNodes.length - 1);
    return this.filterNodes[Math.max(0, idx)];
  }

  get activeOutput(): AudioNode {
    return this.slopeSelect <= 0 ? this.inputGain : this.activeFilter;
  }

  get frequencyParams(): AudioParam[] {
    return this.filterNodes.map(fn => fn.frequency);
  }

  get qParams(): AudioParam[] {
    return this.filterNodes.map(fn => fn.Q);
  }

  override connectFrom(inputNode: RoutedAudioNode): boolean {
    if (!inputNode.audioNode) {
      console.error(
        "Attempting to connect input node " + inputNode.name + " to output node " + this.name + ", but input has no audioNode"
      );
      return false;
    }
    inputNode.audioNode.connect(this.inputGain);
    if (import.meta.env.DEV) {
      console.log(`Connected ${inputNode.name} to ${this.name}`);
    }
    return true;
  }

  override disconnectFrom(inputNode: RoutedAudioNode): void {
    if (inputNode.audioNode) {
      try {
        inputNode.audioNode.disconnect(this.inputGain);
      } catch (e) {
        // Ignore DOMException if already disconnected
      }
    }
  }

  setParams(params: FilterParams) {
    if (params.slope !== undefined) {
      const nextSlope = Math.max(0, Math.floor(params.slope));
      if (nextSlope !== this.slopeSelect) {
        const outputs = [...this.getOutputs()];
        // Disconnect current outputs from the old active node
        outputs.forEach(output => {
          output.disconnectFrom(this);
        });

        this.slopeSelect = nextSlope;
        this.audioNode = this.activeOutput;

        // Reconnect outputs to the new active node
        outputs.forEach(output => {
          output.connectFrom(this);
        });
      }
    }

    if (params.cutoff !== undefined) this.cutoffFreq = params.cutoff;
    if (params.q !== undefined) this.qValue = params.q;
    if (params.type !== undefined) {
      if (typeof params.type === "number") {
        this.filtSelect = params.type;
      } else {
        if (params.type === "lowpass") this.filtSelect = 0;
        else if (params.type === "highpass") this.filtSelect = 1;
        else if (params.type === "bandpass") this.filtSelect = 2;
      }
    }

    this.updateParams(params.smooth);
  }

  private updateParams(smooth = false) {
    const typeStr: BiquadFilterType = 
      this.filtSelect === 0 ? "lowpass" :
      this.filtSelect === 1 ? "highpass" : "bandpass";
    const stageDivisor = Math.max(1, this.slopeSelect);

    this.filterNodes.forEach(fn => {
      if (smooth) {
        setSmoothParam(fn.frequency, this.cutoffFreq, this.context);
        setSmoothParam(fn.Q, this.qValue / stageDivisor, this.context);
      } else {
        fn.frequency.value = this.cutoffFreq;
        fn.Q.value = this.qValue / stageDivisor;
      }
      fn.type = typeStr;
    });
  }

  getLineData(numPoints: number = 1000, fMin: number = 20, fMax: number = 20000) {
    return this.filterAnalyzer.getResponseLineData(
      this.filterNodes[0],
      numPoints,
      fMin,
      fMax,
      this.slopeSelect
    );
  }

  override destroy() {
    try {
      this.inputGain.disconnect(this.filterNodes[0]);
    } catch (e) {}
    for (let i = 0; i < 3; i++) {
      try {
        this.filterNodes[i].disconnect(this.filterNodes[i + 1]);
      } catch (e) {}
    }
    super.destroy();
  }
}
