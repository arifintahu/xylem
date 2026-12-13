// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

// No imports: the shared sources live outside this project root, so the script
// deploys the compiled artifacts by name instead (keeps one build of each contract).
interface Vm {
    function startBroadcast() external;
    function stopBroadcast() external;
    function deployCode(string calldata artifactPath) external returns (address);
    function deployCode(string calldata artifactPath, bytes calldata args) external returns (address);
}

contract Deploy {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    function run() external {
        vm.startBroadcast();
        address oracle = vm.deployCode("Oracle.sol:Oracle");
        vm.deployCode("Vault.sol:Vault", abi.encode(oracle));
        vm.stopBroadcast();
    }
}
