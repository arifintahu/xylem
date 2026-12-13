// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Oracle} from "./Oracle.sol";

contract Vault {
    error Insufficient(uint256 required, uint256 actual);

    event Deposited(address indexed user, uint256 amount);

    Oracle public immutable oracle;
    mapping(address => uint256) public balance;

    constructor(Oracle o) {
        oracle = o;
    }

    function deposit() external payable {
        balance[msg.sender] += msg.value;
        emit Deposited(msg.sender, msg.value);
    }

    function borrow(address asset, uint256 amount) external {
        uint256 required = amount * oracle.getPrice(asset);
        if (balance[msg.sender] < required) revert Insufficient(required, balance[msg.sender]);
        balance[msg.sender] -= required;
    }
}
