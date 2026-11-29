pragma solidity 0.8.28;

contract BervisInvoices {
    enum Status { Missing, Open, Paid, Cancelled }

    struct Invoice {
        bytes32 digest;
        uint256 amount;
        address payer;
        uint64 revision;
        Status status;
        uint256 paidAtBlock;
    }

    mapping(address issuer => mapping(bytes32 id => Invoice)) public invoices;

    error InvalidTerms();
    error InvoiceExists();
    error NotOpen();
    error StaleRevision();
    error WrongAmount();
    error SelfPayment();
    error PayoutFailed();

    event Issued(address indexed issuer, bytes32 indexed id, uint64 revision, bytes32 digest, uint256 amount);
    event Revised(address indexed issuer, bytes32 indexed id, uint64 revision, bytes32 digest, uint256 amount);
    event Cancelled(address indexed issuer, bytes32 indexed id, uint64 revision);
    event Paid(address indexed issuer, bytes32 indexed id, address indexed payer, uint64 revision, bytes32 digest, uint256 amount);

    function issue(bytes32 id, bytes32 digest, uint256 amount) external {
        if (id == bytes32(0) || digest == bytes32(0) || amount == 0) revert InvalidTerms();
        Invoice storage invoice = invoices[msg.sender][id];
        if (invoice.status != Status.Missing) revert InvoiceExists();
        invoice.digest = digest;
        invoice.amount = amount;
        invoice.revision = 1;
        invoice.status = Status.Open;
        emit Issued(msg.sender, id, 1, digest, amount);
    }

    function revise(bytes32 id, uint64 previous, bytes32 digest, uint256 amount) external {
        Invoice storage invoice = current(msg.sender, id, previous);
        if (digest == bytes32(0) || digest == invoice.digest || amount == 0) revert InvalidTerms();
        invoice.revision++;
        invoice.digest = digest;
        invoice.amount = amount;
        emit Revised(msg.sender, id, invoice.revision, digest, amount);
    }

    function cancel(bytes32 id, uint64 revision) external {
        Invoice storage invoice = current(msg.sender, id, revision);
        invoice.status = Status.Cancelled;
        emit Cancelled(msg.sender, id, revision);
    }

    function pay(address payable issuer, bytes32 id, uint64 revision, bytes32 digest) external payable {
        Invoice storage invoice = current(issuer, id, revision);
        if (invoice.digest != digest) revert StaleRevision();
        if (msg.sender == issuer) revert SelfPayment();
        if (msg.value != invoice.amount) revert WrongAmount();
        invoice.status = Status.Paid;
        invoice.payer = msg.sender;
        invoice.paidAtBlock = block.number;
        emit Paid(issuer, id, msg.sender, revision, digest, msg.value);
        (bool sent,) = issuer.call{value: msg.value}("");
        if (!sent) revert PayoutFailed();
    }

    function current(address issuer, bytes32 id, uint64 revision) private view returns (Invoice storage invoice) {
        invoice = invoices[issuer][id];
        if (invoice.status != Status.Open) revert NotOpen();
        if (invoice.revision != revision) revert StaleRevision();
    }
}
