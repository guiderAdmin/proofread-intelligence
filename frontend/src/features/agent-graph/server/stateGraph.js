import crypto from "node:crypto";

export const START = "__start__";
export const END = "__end__";

/**
 * Channel reducer: last non-undefined value wins.
 */
export function lastValue(defaultVal = null) {
  return {
    default: () => (typeof defaultVal === "function" ? defaultVal() : defaultVal),
    reducer: (_prev, next) => (next !== undefined ? next : _prev),
  };
}

/**
 * Channel reducer: append arrays (with optional replacement object `{ __replace: [...] }`).
 */
export function appendList(defaultVal = []) {
  return {
    default: () => (Array.isArray(defaultVal) ? [...defaultVal] : []),
    reducer: (prev = [], next) => {
      if (next && typeof next === "object" && !Array.isArray(next) && Array.isArray(next.__replace)) {
        return [...next.__replace];
      }
      if (Array.isArray(next)) return [...prev, ...next];
      if (next !== undefined) return [...prev, next];
      return prev;
    },
  };
}

/**
 * Channel reducer: shallow object merge.
 */
export function mergeObject(defaultVal = {}) {
  return {
    default: () => ({ ...(defaultVal || {}) }),
    reducer: (prev = {}, next) => {
      if (!next || typeof next !== "object") return prev;
      return { ...prev, ...next };
    },
  };
}

/**
 * LangGraph-compatible stateful multi-agent StateGraph execution engine.
 * Supports deterministic nodes, conditional routers, bounded critic loops,
 * structured multi-agent decision traces, and pluggable checkpoint persistence.
 */
export class StateGraph {
  constructor({ channels = {} } = {}) {
    this.channels = channels;
    this.nodes = new Map();
    this.edges = new Map();
    this.conditionalEdges = new Map();
  }

  addNode(name, handler) {
    if (!name || name === START || name === END) {
      throw new Error(`Invalid graph node name: ${String(name)}`);
    }
    if (typeof handler !== "function") {
      throw new Error(`Node "${name}" requires a function handler.`);
    }
    this.nodes.set(name, handler);
    return this;
  }

  addEdge(from, to) {
    this.edges.set(from, to);
    return this;
  }

  addConditionalEdges(from, routerFn, pathMap = null) {
    if (typeof routerFn !== "function") {
      throw new Error(`Conditional edge from "${from}" requires a router function.`);
    }
    this.conditionalEdges.set(from, { routerFn, pathMap });
    return this;
  }

  _initState(initialInput = {}) {
    const state = {};
    for (const [key, spec] of Object.entries(this.channels)) {
      if (spec && typeof spec.default === "function") {
        state[key] = spec.default();
      } else {
        state[key] = undefined;
      }
    }
    return this._applyUpdate(state, initialInput);
  }

  _applyUpdate(state, update) {
    if (!update || typeof update !== "object") return state;
    const nextState = { ...state };
    for (const [key, value] of Object.entries(update)) {
      if (value === undefined) continue;
      const spec = this.channels[key];
      if (spec && typeof spec.reducer === "function") {
        nextState[key] = spec.reducer(state[key], value);
      } else {
        nextState[key] = value;
      }
    }
    return nextState;
  }

  compile({ checkpointer = null, maxSteps = 16, graphName = "agent-graph" } = {}) {
    const graph = this;

    return {
      async invoke(initialInput = {}, config = {}) {
        const runId = config?.runId || `run_${crypto.randomUUID().slice(0, 12)}`;
        const startedAt = Date.now();
        let state = graph._initState(initialInput);
        const agentTrace = Array.isArray(state.agentTrace) ? [...state.agentTrace] : [];

        let current = graph.edges.get(START);
        if (!current && graph.conditionalEdges.has(START)) {
          const cond = graph.conditionalEdges.get(START);
          const key = await cond.routerFn(state);
          current = cond.pathMap ? cond.pathMap[key] ?? END : key;
        }
        if (!current) {
          throw new Error(`Graph "${graphName}" has no outgoing edge from START.`);
        }

        let step = 0;
        let finalRoute = "completed";

        try {
          while (current && current !== END) {
            step += 1;
            if (step > maxSteps) {
              finalRoute = "max_steps_reached";
              agentTrace.push({
                step,
                agent: "graph_guard",
                decision: "Halt at maxSteps bound",
                reasoning: `Stopped cleanly after ${maxSteps} agent transitions to prevent runaway loops.`,
                latencyMs: 0,
                timestamp: new Date().toISOString(),
              });
              break;
            }

            const nodeHandler = graph.nodes.get(current);
            if (!nodeHandler) {
              throw new Error(`Missing node "${current}" in graph "${graphName}".`);
            }

            const nodeStart = Date.now();
            const rawResult = await nodeHandler(state, config);
            const latencyMs = Date.now() - nodeStart;

            if (rawResult && typeof rawResult === "object") {
              const { _traceDecision, _traceReasoning, _traceMetrics, ...statePatch } = rawResult;
              state = graph._applyUpdate(state, statePatch);
              agentTrace.push({
                step,
                agent: current,
                decision: String(_traceDecision || `Executed ${current}`),
                reasoning: String(_traceReasoning || ""),
                latencyMs,
                ...( _traceMetrics && typeof _traceMetrics === "object" ? { metrics: _traceMetrics } : {}),
                timestamp: new Date().toISOString(),
              });
            } else {
              agentTrace.push({
                step,
                agent: current,
                decision: `Executed ${current}`,
                reasoning: "",
                latencyMs,
                timestamp: new Date().toISOString(),
              });
            }

            if (checkpointer && typeof checkpointer.saveCheckpoint === "function") {
              await checkpointer
                .saveCheckpoint({
                  runId,
                  graphName,
                  step,
                  node: current,
                  status: "running",
                  decisionTrace: agentTrace,
                  sessionId: config?.sessionId || null,
                  bookId: config?.bookId || null,
                  totalLatencyMs: Date.now() - startedAt,
                })
                .catch(() => {});
            }

            if (graph.conditionalEdges.has(current)) {
              const { routerFn, pathMap } = graph.conditionalEdges.get(current);
              const routeKey = await routerFn(state, config);
              current = pathMap ? pathMap[routeKey] ?? END : routeKey || END;
            } else if (graph.edges.has(current)) {
              current = graph.edges.get(current);
            } else {
              current = END;
            }
          }
        } catch (err) {
          finalRoute = "error";
          agentTrace.push({
            step: step + 1,
            agent: current || "graph",
            decision: "Failed",
            reasoning: String(err?.message || err || "Graph error"),
            latencyMs: 0,
            timestamp: new Date().toISOString(),
          });
          if (checkpointer && typeof checkpointer.saveCheckpoint === "function") {
            await checkpointer
              .saveCheckpoint({
                runId,
                graphName,
                step,
                node: current || "error",
                status: "error",
                finalRoute,
                decisionTrace: agentTrace,
                sessionId: config?.sessionId || null,
                bookId: config?.bookId || null,
                totalLatencyMs: Date.now() - startedAt,
              })
              .catch(() => {});
          }
          throw err;
        }

        const totalLatencyMs = Date.now() - startedAt;
        if (checkpointer && typeof checkpointer.saveCheckpoint === "function") {
          await checkpointer
            .saveCheckpoint({
              runId,
              graphName,
              step,
              node: END,
              status: "completed",
              finalRoute,
              decisionTrace: agentTrace,
              metrics: {
                steps: step,
                retryCount: Number(state.retryCount || 0),
                modelCalls: Number(state.modelCalls || 0),
              },
              sessionId: config?.sessionId || null,
              bookId: config?.bookId || null,
              totalLatencyMs,
            })
            .catch(() => {});
        }

        return {
          ...state,
          runId,
          graphName,
          finalRoute,
          agentTrace,
          totalLatencyMs,
        };
      },
    };
  }
}
