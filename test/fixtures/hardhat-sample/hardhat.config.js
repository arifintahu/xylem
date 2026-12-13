import { defineConfig } from "hardhat/config";

// Hardhat 3 refuses sources outside the project root (HHE900), so the shared
// ../contracts sources are copied into ./contracts by `npm run copy-sources`.
export default defineConfig({
  solidity: "0.8.28",
});
