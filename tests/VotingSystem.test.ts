import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, boolCV, principalCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_VOTING_CLOSED = 101;
const ERR_ALREADY_VOTED = 102;
const ERR_INVALID_PROPOSAL = 103;
const ERR_INVALID_VOTE_AMOUNT = 104;
const ERR_INSUFFICIENT_TOKENS = 105;
const ERR_VOTING_NOT_STARTED = 106;
const ERR_PROPOSAL_NOT_ACTIVE = 107;
const ERR_INVALID_THRESHOLD = 108;
const ERR_INVALID_DURATION = 109;
const ERR_NO_VOTES = 110;
const ERR_PROPOSAL_ALREADY_FINALIZED = 111;
const ERR_INVALID_TOKEN_CONTRACT = 112;
const ERR_TRANSFER_FAILED = 113;
const ERR_INVALID_WEIGHT = 114;
const ERR_MAX_PROPOSALS_EXCEEDED = 115;
const ERR_INVALID_START_TIME = 116;
const ERR_INVALID_END_TIME = 117;
const ERR_END_BEFORE_START = 118;
const ERR_PROPOSAL_NOT_FOUND = 119;
const ERR_ONLY_ADMIN = 120;
const ERR_INVALID_ADMIN = 121;
const ERR_ADMIN_ALREADY_SET = 122;
const ERR_ZERO_DURATION = 123;
const ERR_INVALID_QUORUM = 124;
const ERR_QUORUM_NOT_MET = 125;
const ERR_VOTE_NOT_CHANGEABLE = 126;
const ERR_INVALID_VOTE_TYPE = 127;
const ERR_PROPOSAL_FINALIZED = 128;

interface Proposal {
  description: string;
  startTime: number;
  endTime: number;
  yesVotes: number;
  noVotes: number;
  totalVotes: number;
  finalized: boolean;
  approved: boolean;
  proposer: string;
}

interface Vote {
  amount: number;
  vote: boolean;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class VotingSystemMock {
  state: {
    admin: string;
    votingDuration: number;
    approvalThreshold: number;
    nextProposalId: number;
    maxProposals: number;
    quorumPercentage: number;
    totalGovernanceTokens: number;
    tokenContract: string;
    proposals: Map<number, Proposal>;
    votes: Map<string, Vote>;
    voterTokenBalances: Map<string, number>;
  } = {
    admin: "ST1TEST",
    votingDuration: 604800,
    approvalThreshold: 51,
    nextProposalId: 0,
    maxProposals: 1000,
    quorumPercentage: 20,
    totalGovernanceTokens: 0,
    tokenContract: "ST1TEST",
    proposals: new Map(),
    votes: new Map(),
    voterTokenBalances: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  transfers: Array<{ amount: number; from: string; to: string }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      admin: "ST1TEST",
      votingDuration: 604800,
      approvalThreshold: 51,
      nextProposalId: 0,
      maxProposals: 1000,
      quorumPercentage: 20,
      totalGovernanceTokens: 0,
      tokenContract: "ST1TEST",
      proposals: new Map(),
      votes: new Map(),
      voterTokenBalances: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.transfers = [];
  }

  getProposal(id: number): Proposal | undefined {
    return this.state.proposals.get(id);
  }

  getVote(id: number, voter: string): Vote | undefined {
    return this.state.votes.get(`${id}-${voter}`);
  }

  getVoterBalance(voter: string): number {
    return this.state.voterTokenBalances.get(voter) || 0;
  }

  getTotalTokens(): number {
    return this.state.totalGovernanceTokens;
  }

  isVotingOpen(id: number): boolean {
    const proposal = this.getProposal(id);
    if (!proposal) return false;
    return this.blockHeight >= proposal.startTime &&
           this.blockHeight < proposal.endTime &&
           !proposal.finalized;
  }

  getApprovalThreshold(): number {
    return this.state.approvalThreshold;
  }

  getQuorumPercentage(): number {
    return this.state.quorumPercentage;
  }

  setAdmin(newAdmin: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_ONLY_ADMIN };
    if (newAdmin === this.state.admin) return { ok: false, value: ERR_INVALID_ADMIN };
    this.state.admin = newAdmin;
    return { ok: true, value: true };
  }

  setVotingDuration(newDuration: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_ONLY_ADMIN };
    if (newDuration <= 0) return { ok: false, value: ERR_INVALID_DURATION };
    this.state.votingDuration = newDuration;
    return { ok: true, value: true };
  }

  setApprovalThreshold(newThreshold: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_ONLY_ADMIN };
    if (newThreshold <= 0 || newThreshold > 100) return { ok: false, value: ERR_INVALID_THRESHOLD };
    this.state.approvalThreshold = newThreshold;
    return { ok: true, value: true };
  }

  setQuorumPercentage(newQuorum: number): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_ONLY_ADMIN };
    if (newQuorum <= 0 || newQuorum > 100) return { ok: false, value: ERR_INVALID_QUORUM };
    this.state.quorumPercentage = newQuorum;
    return { ok: true, value: true };
  }

  setTokenContract(newContract: string): Result<boolean> {
    if (this.caller !== this.state.admin) return { ok: false, value: ERR_ONLY_ADMIN };
    if (newContract === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_TOKEN_CONTRACT };
    this.state.tokenContract = newContract;
    return { ok: true, value: true };
  }

  depositTokens(amount: number): Result<boolean> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_VOTE_AMOUNT };
    const balance = this.getVoterBalance(this.caller);
    this.transfers.push({ amount, from: this.caller, to: "contract" });
    this.state.voterTokenBalances.set(this.caller, balance + amount);
    this.state.totalGovernanceTokens += amount;
    return { ok: true, value: true };
  }

  withdrawTokens(amount: number): Result<boolean> {
    const balance = this.getVoterBalance(this.caller);
    if (amount > balance) return { ok: false, value: ERR_INSUFFICIENT_TOKENS };
    this.transfers.push({ amount, from: "contract", to: this.caller });
    this.state.voterTokenBalances.set(this.caller, balance - amount);
    this.state.totalGovernanceTokens -= amount;
    return { ok: true, value: true };
  }

  createProposal(description: string, start: number, end: number): Result<number> {
    const id = this.state.nextProposalId;
    if (id >= this.state.maxProposals) return { ok: false, value: ERR_MAX_PROPOSALS_EXCEEDED };
    if (start < this.blockHeight || end <= start) return { ok: false, value: ERR_END_BEFORE_START };
    this.state.proposals.set(id, {
      description,
      startTime: start,
      endTime: end,
      yesVotes: 0,
      noVotes: 0,
      totalVotes: 0,
      finalized: false,
      approved: false,
      proposer: this.caller,
    });
    this.state.nextProposalId++;
    return { ok: true, value: id };
  }

  vote(id: number, amount: number, inFavor: boolean): Result<boolean> {
    const proposal = this.getProposal(id);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL };
    const balance = this.getVoterBalance(this.caller);
    const existingVote = this.getVote(id, this.caller);
    if (!this.isVotingOpen(id)) return { ok: false, value: ERR_VOTING_CLOSED };
    if (amount <= 0) return { ok: false, value: ERR_INVALID_VOTE_AMOUNT };
    if (amount > balance) return { ok: false, value: ERR_INSUFFICIENT_TOKENS };
    if (existingVote) return { ok: false, value: ERR_ALREADY_VOTED };
    if (inFavor) {
      proposal.yesVotes += amount;
    } else {
      proposal.noVotes += amount;
    }
    proposal.totalVotes += amount;
    this.state.proposals.set(id, proposal);
    this.state.votes.set(`${id}-${this.caller}`, { amount, vote: inFavor });
    this.state.voterTokenBalances.set(this.caller, balance - amount);
    return { ok: true, value: true };
  }

  finalizeProposal(id: number): Result<boolean> {
    const proposal = this.getProposal(id);
    if (!proposal) return { ok: false, value: ERR_INVALID_PROPOSAL };
    if (this.blockHeight < proposal.endTime) return { ok: false, value: ERR_VOTING_NOT_STARTED };
    if (proposal.finalized) return { ok: false, value: ERR_PROPOSAL_ALREADY_FINALIZED };
    const quorumRequired = (this.state.totalGovernanceTokens * this.state.quorumPercentage) / 100;
    if (proposal.totalVotes < quorumRequired) return { ok: false, value: ERR_QUORUM_NOT_MET };
    const approved = proposal.yesVotes > (proposal.totalVotes * this.state.approvalThreshold) / 100;
    proposal.finalized = true;
    proposal.approved = approved;
    this.state.proposals.set(id, proposal);
    return { ok: true, value: approved };
  }

  getProposalCount(): Result<number> {
    return { ok: true, value: this.state.nextProposalId };
  }

  hasVoted(id: number, voter: string): Result<boolean> {
    return { ok: true, value: !!this.getVote(id, voter) };
  }
}

describe("VotingSystem", () => {
  let contract: VotingSystemMock;

  beforeEach(() => {
    contract = new VotingSystemMock();
    contract.reset();
  });

  it("creates a proposal successfully", () => {
    contract.blockHeight = 100;
    const result = contract.createProposal("Test Proposal", 101, 201);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);
    const proposal = contract.getProposal(0);
    expect(proposal?.description).toBe("Test Proposal");
    expect(proposal?.startTime).toBe(101);
    expect(proposal?.endTime).toBe(201);
    expect(proposal?.proposer).toBe("ST1TEST");
  });

  it("rejects proposal with invalid times", () => {
    contract.blockHeight = 100;
    const result = contract.createProposal("Invalid", 99, 150);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_END_BEFORE_START);
  });

  it("deposits tokens successfully", () => {
    const result = contract.depositTokens(1000);
    expect(result.ok).toBe(true);
    expect(contract.getVoterBalance("ST1TEST")).toBe(1000);
    expect(contract.getTotalTokens()).toBe(1000);
  });

  it("votes successfully", () => {
    contract.depositTokens(1000);
    contract.blockHeight = 100;
    contract.createProposal("Vote Test", 100, 200);
    contract.blockHeight = 150;
    const result = contract.vote(0, 500, true);
    expect(result.ok).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.yesVotes).toBe(500);
    expect(proposal?.totalVotes).toBe(500);
    expect(contract.getVoterBalance("ST1TEST")).toBe(500);
  });

  it("rejects vote when already voted", () => {
    contract.depositTokens(1000);
    contract.blockHeight = 100;
    contract.createProposal("Vote Test", 100, 200);
    contract.blockHeight = 150;
    contract.vote(0, 500, true);
    const result = contract.vote(0, 200, false);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_ALREADY_VOTED);
  });

  it("finalizes proposal successfully", () => {
    contract.depositTokens(1000);
    contract.blockHeight = 100;
    contract.createProposal("Finalize Test", 100, 200);
    contract.blockHeight = 150;
    contract.vote(0, 600, true);
    contract.blockHeight = 201;
    const result = contract.finalizeProposal(0);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(0);
    expect(proposal?.finalized).toBe(true);
    expect(proposal?.approved).toBe(true);
  });

  it("rejects finalize without quorum", () => {
    contract.depositTokens(1000);
    contract.blockHeight = 100;
    contract.createProposal("Quorum Test", 100, 200);
    contract.blockHeight = 150;
    contract.vote(0, 100, true);
    contract.blockHeight = 201;
    const result = contract.finalizeProposal(0);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_QUORUM_NOT_MET);
  });

  it("sets approval threshold successfully", () => {
    const result = contract.setApprovalThreshold(60);
    expect(result.ok).toBe(true);
    expect(contract.getApprovalThreshold()).toBe(60);
  });

  it("rejects invalid threshold", () => {
    const result = contract.setApprovalThreshold(101);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_THRESHOLD);
  });

  it("withdraws tokens successfully", () => {
    contract.depositTokens(1000);
    const result = contract.withdrawTokens(400);
    expect(result.ok).toBe(true);
    expect(contract.getVoterBalance("ST1TEST")).toBe(600);
    expect(contract.getTotalTokens()).toBe(600);
  });

  it("rejects withdraw more than balance", () => {
    contract.depositTokens(1000);
    const result = contract.withdrawTokens(1200);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_TOKENS);
  });

  it("checks if voted correctly", () => {
    contract.depositTokens(1000);
    contract.blockHeight = 100;
    contract.createProposal("Voted Test", 100, 200);
    contract.blockHeight = 150;
    contract.vote(0, 500, true);
    const result = contract.hasVoted(0, "ST1TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
  });
});