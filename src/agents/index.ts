import type { Agent } from "./agent.ts";
import { random } from "./random.ts";
import { balanced, blocker, builder, greedy, saver } from "./strategies.ts";
import { expert, instinctive, loner, master, realist, spender } from "./thinkers.ts";

/** Every released agent. Each has a locked checksum of its play in fixtures/agents/. */
export const AGENTS: readonly Agent[] = [random, greedy, saver, builder, blocker, balanced, instinctive, expert, master, loner, spender, realist];

export const agentId = (agent: Agent): string => `${agent.name}@${agent.version}`;
