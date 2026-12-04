#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]] || [[ ! -d "$1" ]] || [[ ! "$2" =~ ^[0-9]+$ ]]; then
    echo "Usage: $0 <lessons-dir> <insert-number>" >&2
    exit 1
fi

dir="${1%/}"
insert_at=$((10#$2))

entries=()
for path in "$dir"/*; do
    [[ -d "$path" ]] || continue
    name="$(basename "$path")"
    if [[ "$name" =~ ^([0-9]+)-(.*)$ ]]; then
        num=$((10#${BASH_REMATCH[1]}))
        rest="${BASH_REMATCH[2]}"
        if (( num >= insert_at )); then
            entries+=("$num"$'\t'"$name"$'\t'"$rest")
        fi
    fi
done

(( ${#entries[@]} > 0 )) || exit 0

# Rename from highest number down to avoid collisions
while IFS=$'\t' read -r num name rest; do
    new_name="$((num + 1))-$rest"
    if [[ -e "$dir/$new_name" ]]; then
        echo "Collision: $dir/$new_name already exists" >&2
        exit 1
    fi
    mv -v "$dir/$name" "$dir/$new_name"
done < <(printf '%s\n' "${entries[@]}" | sort -t$'\t' -k1,1nr)
