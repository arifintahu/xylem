import { create } from 'zustand';
import type { Block, Transaction } from 'viem';
import type { StreamStatus } from '../lib/streamStatus';

interface BlockState {
  currentBlock: Block | null;
  blocks: Block[];
  transactions: Transaction[];
  gasPrice: bigint | null;
  maxPriorityFeePerGas: bigint | null;
  baseFee: bigint | null;
  status: StreamStatus;
  lastError: string | null;
  /** Bumped on every chain reset; part of the query keys so pre-reset results are never reused. */
  epoch: number;
  resetNoticeVisible: boolean;
  addBlock: (block: Block) => void;
  addTransactions: (txs: Transaction[]) => void;
  setGasData: (gasPrice: bigint, maxPriorityFeePerGas: bigint, baseFee: bigint) => void;
  setStatus: (status: StreamStatus, error?: string | null) => void;
  chainReset: () => void;
  dismissResetNotice: () => void;
  reset: () => void;
}

export const useBlockStore = create<BlockState>((set) => ({
  currentBlock: null,
  blocks: [],
  transactions: [],
  gasPrice: null,
  maxPriorityFeePerGas: null,
  baseFee: null,
  status: 'connecting',
  lastError: null,
  epoch: 0,
  resetNoticeVisible: false,
  addBlock: (block) =>
    set((state) => {
      // Avoid duplicates
      if (state.blocks.find((b) => b.hash === block.hash)) return state;
      const newBlocks = [block, ...state.blocks].slice(0, 50); // Keep last 50 blocks
      return {
        blocks: newBlocks,
        currentBlock: block,
        baseFee: block.baseFeePerGas || state.baseFee,
      };
    }),
  addTransactions: (txs) =>
    set((state) => {
      // Simple deduplication based on hash, though strictly incoming blocks shouldn't overlap much if sequential
      // But re-orgs or initial fetch might overlap
      // New transactions should be at the top
      const known = new Set(state.transactions.map((t) => t.hash));
      const fresh = txs.filter((t) => !known.has(t.hash));
      if (fresh.length === 0) return state;
      const newTxs = [...fresh, ...state.transactions].slice(0, 100);
      return { transactions: newTxs };
    }),
  setGasData: (gasPrice, maxPriorityFeePerGas, baseFee) =>
    set({ gasPrice, maxPriorityFeePerGas, baseFee }),
  setStatus: (status, error = null) => set({ status, lastError: error }),
  chainReset: () =>
    set((state) => ({
      currentBlock: null,
      blocks: [],
      transactions: [],
      epoch: state.epoch + 1,
      resetNoticeVisible: true,
    })),
  dismissResetNotice: () => set({ resetNoticeVisible: false }),
  reset: () =>
    set({
      currentBlock: null,
      blocks: [],
      transactions: [],
      status: 'connecting',
      lastError: null,
      resetNoticeVisible: false,
    }),
}));
