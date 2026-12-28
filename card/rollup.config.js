import resolve from "@rollup/plugin-node-resolve";
import typescript from "@rollup/plugin-typescript";

// One file, served by the integration (custom_components/meihumiditycontrol/card.py).
export default {
  input: "src/mei-humidity-control-card.ts",
  output: {
    file: "../custom_components/meihumiditycontrol/frontend/mei-humidity-control-card.js",
    format: "es",
    inlineDynamicImports: true,
  },
  plugins: [resolve(), typescript()],
};
