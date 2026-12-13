// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

contract Oracle {
    mapping(address => uint256) public price;

    function setPrice(address asset, uint256 p) external {
        price[asset] = p;
    }

    function getPrice(address asset) external view returns (uint256) {
        return price[asset];
    }
}
