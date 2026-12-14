module.exports = {
  root: true,
  env: {
    node: true,
  },
  extends: ['plugin:vue/vue3-essential', 'eslint:recommended', '@vue/eslint-config-prettier'],
  parserOptions: {
    parser: '@babel/eslint-parser',
    requireConfigFile: false,
  },
  rules: {
    'no-console': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
    'no-debugger': process.env.NODE_ENV === 'production' ? 'warn' : 'off',
    'vue/multi-word-component-names': 'off',
  },
  overrides: [
    {
      // 备件/设备表单体：父组件传入可写 form 对象，子组件直接改字段
      files: [
        '**/equipment/spare-parts/components/SparePartFormBody.vue',
        '**/equipment/components/DeviceFormBody.vue',
      ],
      rules: {
        'vue/no-mutating-props': 'off',
      },
    },
  ],
}
