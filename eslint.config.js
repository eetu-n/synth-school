import tsdoc from 'eslint-plugin-tsdoc';
import jsdoc from 'eslint-plugin-jsdoc';

export default [
  {
    files: ['src/**/*.ts'],
    ignores: [],
    plugins: {
      tsdoc,
      jsdoc
    },
    rules: {
      'tsdoc/syntax': 'warn',
      'jsdoc/require-jsdoc': [
        'warn',
        {
          publicOnly: true,
          require: {
            FunctionDeclaration: true,
            ArrowFunctionExpression: true,
            ClassDeclaration: true
          }
        }
      ]
    }
  }
];