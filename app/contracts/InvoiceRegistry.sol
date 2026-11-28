pragma solidity 0.8.28;

contract InvoiceRegistry {
    mapping(address publisher => mapping(bytes32 digest => uint256 blockNumber)) public firstSeen;

    event Recorded(address indexed publisher, bytes32 indexed digest);
    error EmptyDigest();
    error AlreadyRecorded();

    function record(bytes32 digest) external {
        if (digest == bytes32(0)) revert EmptyDigest();
        if (firstSeen[msg.sender][digest] != 0) revert AlreadyRecorded();
        firstSeen[msg.sender][digest] = block.number;
        emit Recorded(msg.sender, digest);
    }
}
