import { createComponent as createComponent2, mergeProps as mergeProps3, memo as memo2, createElement, setProp, insert, useRenderer, effect } from '../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { Show, Switch, Match, createSignal, createMemo, For } from '../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { useTheme } from '../../context/theme.mjs';
import { reasoningSummary } from '../../context/thinking.mjs';
import { SplitBorder } from '../../ui/border.mjs';
import { duration } from '../../../../util/src/duration.mjs';
import { GroupAnchor, EntryAnchor, visitEntries } from './anchor-view.mjs';
import { groupID } from './anchors.mjs';
import { instructionPaths } from './grouping/session.mjs';
import { summarizeActivity } from './activity-summary.mjs';
import { InlineToolRow, ReasoningBody, reasoningContent, toolDisplay } from './message-parts.mjs';
import { use } from './render-context.mjs';
import { resolvePart } from './rows.mjs';
import { RGBA2 } from '../../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function SessionGroupView(props) {
  return createComponent2(Group, mergeProps3(props, {
    get node() {
      return props.row;
    },
    level: 0,
    get completed() {
      return props.row.completed;
    },
    get pending() {
      return memo2(() => !!(props.row.kind === "exploration" || props.row.kind === "activity"))() ? props.row.pending : [];
    }
  }));
}
function Group(props) {
  return createComponent2(Show, {
    get when() {
      return props.node.kind;
    },
    keyed: true,
    children: (kind) => createComponent2(Switch, {
      get fallback() {
        return createComponent2(GroupContent, props);
      },
      get children() {
        return [createComponent2(Match, {
          when: kind === "activity",
          get children() {
            return createComponent2(ActivityGroup, props);
          }
        }), createComponent2(Match, {
          when: kind === "instructions",
          get children() {
            return createComponent2(InstructionsGroup, props);
          }
        })];
      }
    })
  });
}
function GroupContent(props) {
  const ctx = use();
  const theme = useTheme();
  const disclosure = useDisclosure(props);
  const id = disclosure.id;
  const expanded = disclosure.expanded;
  const [hover, setHover] = createSignal(false);
  const entries = createMemo(() => descendants(props.node));
  const refs = createMemo(() => entries().flatMap((entry) => entry.type === "part" && !isPending(entry, props.pending) ? [entry.ref] : []));
  const thoughts = createMemo(() => props.node.kind !== "reasoning" ? [] : refs().flatMap((ref) => {
    const message = props.message(ref.messageID);
    if (message?.type !== "assistant") return [];
    const part = resolvePart(message, ref.partID);
    if (part?.type !== "reasoning" || !reasoningContent(part)) return [];
    return [{
      message,
      part
    }];
  }));
  const tools = createMemo(() => props.node.kind !== "exploration" ? [] : refs().flatMap((ref) => {
    const message = props.message(ref.messageID);
    if (message?.type !== "assistant") return [];
    const part = resolvePart(message, ref.partID);
    return part?.type === "tool" ? [part] : [];
  }));
  const latest = createMemo((previous) => {
    const item = thoughts().at(-1);
    if (!item) return previous;
    const title = reasoningSummary(reasoningContent(item.part)).title;
    if (title) return title;
    if (item.part.time?.completed !== void 0 || item.message.time.completed !== void 0) return null;
    return previous;
  }, null);
  const duration$1 = createMemo(() => thoughts().reduce((total, item) => {
    const start = item.part.time?.created;
    const end = item.part.time?.completed;
    return total + (start === void 0 || end === void 0 ? 0 : Math.max(0, end - start));
  }, 0));
  const grouped = () => props.node.kind === "reasoning" ? ctx.thinkingMode() === "hide" : ctx.groupExploration();
  const completed = () => props.node.kind === "reasoning" ? props.completed : props.completed || tools().length > 0 && tools().every((part) => part.time.completed !== void 0);
  const label = createMemo(() => {
    const counts = tools().reduce((result, part) => {
      const tool = toolDisplay(part.name);
      const name = tool === "grep" || tool === "glob" || tool === "websearch" ? "search" : tool === "webfetch" ? "fetch" : tool;
      result[name] = (result[name] ?? 0) + 1;
      return result;
    }, {});
    const names = Object.entries(counts).map(([name, count]) => `${count} ${count === 1 ? name : name === "search" || name === "fetch" ? `${name}es` : `${name}s`}`);
    return `${completed() ? "Explored" : "Exploring"}: ${names.join(", ")}`;
  });
  const toggle = () => disclosure.toggle();
  const children = (mode) => createComponent2(Children, mergeProps3(props, {
    get nodes() {
      return props.node.children;
    },
    mode
  }));
  return createComponent2(GroupAnchor, {
    get groupID() {
      return id();
    },
    get active() {
      return memo2(() => !!grouped())() && (props.node.kind === "reasoning" ? thoughts().length > 0 : tools().length > 0);
    },
    get children() {
      return [createComponent2(Show, {
        get when() {
          return props.node.kind === "reasoning";
        },
        get fallback() {
          return createComponent2(Show, {
            get when() {
              return grouped();
            },
            get fallback() {
              return children("normal");
            },
            get children() {
              return [createComponent2(Show, {
                get when() {
                  return tools().length > 0;
                },
                get children() {
                  return createComponent2(InlineToolRow, {
                    get icon() {
                      return completed() ? "→" : "✱";
                    },
                    get color() {
                      return memo2(() => !!hover())() ? theme.text.base : theme.text.muted;
                    },
                    get complete() {
                      return completed();
                    },
                    get pending() {
                      return label();
                    },
                    get spinner() {
                      return !completed();
                    },
                    onMouseOver: () => setHover(true),
                    onMouseOut: () => setHover(false),
                    onMouseUp: toggle,
                    get children() {
                      return label();
                    }
                  });
                }
              }), createComponent2(Show, {
                get when() {
                  return memo2(() => !!expanded())() && tools().length > 0;
                },
                get children() {
                  return children("tool");
                }
              }), createComponent2(Show, {
                get when() {
                  return !props.imagesOutside;
                },
                get children() {
                  return props.images(tools());
                }
              })];
            }
          });
        },
        get children() {
          return createComponent2(Show, {
            get when() {
              return thoughts().length > 0;
            },
            get children() {
              return createComponent2(Show, {
                get when() {
                  return grouped();
                },
                get fallback() {
                  return children("normal");
                },
                get children() {
                  return [createComponent2(InlineToolRow, {
                    get icon() {
                      return expanded() ? "-" : "+";
                    },
                    get color() {
                      return memo2(() => !!!props.completed)() ? theme.text.base : memo2(() => !!(hover() || expanded()))() ? theme.text.feedback.warning.base : RGBA2.fromValues(theme.text.feedback.warning.base.r, theme.text.feedback.warning.base.g, theme.text.feedback.warning.base.b, 0.6);
                    },
                    get complete() {
                      return props.completed;
                    },
                    get pending() {
                      return memo2(() => !!latest())() ? `Thinking: ${latest()}` : "Thinking";
                    },
                    get spinner() {
                      return !props.completed;
                    },
                    onMouseOver: () => setHover(true),
                    onMouseOut: () => setHover(false),
                    onMouseUp: toggle,
                    get children() {
                      return [memo2(() => memo2(() => !!props.completed)() ? "Thought" : memo2(() => !!latest())() ? `Thinking: ${latest()}` : "Thinking"), createComponent2(Show, {
                        get when() {
                          return memo2(() => !!(props.completed && !expanded()))() && latest();
                        },
                        get children() {
                          return [": ", memo2(() => latest())];
                        }
                      }), createComponent2(Show, {
                        get when() {
                          return memo2(() => !!props.completed)() && thoughts().length > 1;
                        },
                        get children() {
                          return [" · ", memo2(() => thoughts().length), " steps"];
                        }
                      }), createComponent2(Show, {
                        get when() {
                          return memo2(() => !!props.completed)() && duration$1();
                        },
                        get children() {
                          return [" · ", memo2(() => duration(duration$1()))];
                        }
                      })];
                    }
                  }), createComponent2(Show, {
                    get when() {
                      return expanded();
                    },
                    get children() {
                      var _el$ = createElement("box");
                      setProp(_el$, "paddingLeft", 3);
                      insert(_el$, () => children("thought"));
                      return _el$;
                    }
                  })];
                }
              });
            }
          });
        }
      }), createComponent2(PendingEntries, mergeProps3(props, {
        get entries() {
          return entries();
        }
      }))];
    }
  });
}
function ActivityGroup(props) {
  const theme = useTheme();
  const disclosure = useDisclosure(props);
  const [hover, setHover] = createSignal(false);
  const entries = createMemo(() => descendants(props.node));
  const summary = createMemo(() => summarizeActivity(props.node, props.message, props.pending, props.completed));
  return createComponent2(GroupAnchor, {
    get groupID() {
      return disclosure.id();
    },
    get active() {
      return summary().label !== "";
    },
    get children() {
      return [createComponent2(Show, {
        get when() {
          return summary().label;
        },
        get children() {
          return [createComponent2(InlineToolRow, {
            get icon() {
              return disclosure.expanded() ? "−" : "+";
            },
            get color() {
              return memo2(() => !!hover())() ? theme.text.base : theme.text.muted;
            },
            complete: true,
            get pending() {
              return summary().label;
            },
            get spinner() {
              return memo2(() => !!!disclosure.expanded())() && summary().active;
            },
            onMouseOver: () => setHover(true),
            onMouseOut: () => setHover(false),
            onMouseUp: (event) => disclosure.toggle(event.currentTarget),
            get children() {
              return summary().label;
            }
          }), createComponent2(Show, {
            get when() {
              return disclosure.expanded();
            },
            get children() {
              var _el$2 = createElement("box");
              setProp(_el$2, "flexDirection", "column");
              setProp(_el$2, "gap", 1);
              setProp(_el$2, "marginTop", 1);
              insert(_el$2, createComponent2(Children, mergeProps3(props, {
                get nodes() {
                  return props.node.children;
                },
                mode: "normal"
              })));
              return _el$2;
            }
          })];
        }
      }), createComponent2(PendingEntries, mergeProps3(props, {
        get entries() {
          return entries();
        }
      }))];
    }
  });
}
function InstructionsGroup(props) {
  const theme = useTheme();
  const disclosure = useDisclosure(props);
  const [hover, setHover] = createSignal(false);
  const files = createMemo(() => new Set(descendants(props.node).flatMap((entry) => entry.type === "message" ? instructionPaths(props.message(entry.messageID)) : [])).size);
  return createComponent2(GroupAnchor, {
    get groupID() {
      return disclosure.id();
    },
    get active() {
      return files() > 0;
    },
    get children() {
      return [createComponent2(InlineToolRow, {
        icon: "◈",
        get color() {
          return memo2(() => !!hover())() ? theme.text.base : theme.text.muted;
        },
        complete: true,
        pending: "",
        onMouseOver: () => setHover(true),
        onMouseOut: () => setHover(false),
        onMouseUp: () => disclosure.toggle(),
        get children() {
          return ["Instructions: ", memo2(() => files()), " ", memo2(() => files() === 1 ? "file" : "files")];
        }
      }), createComponent2(Show, {
        get when() {
          return disclosure.expanded();
        },
        get children() {
          return createComponent2(Children, mergeProps3(props, {
            get nodes() {
              return props.node.children;
            },
            mode: "normal"
          }));
        }
      })];
    }
  });
}
function useDisclosure(props) {
  const ctx = use();
  const renderer = useRenderer();
  const id = createMemo(() => groupID(props.node, props.level));
  const expanded = () => {
    const key = id();
    return key ? ctx.groupExpanded(key, props.node.kind) : false;
  };
  return {
    id,
    expanded,
    toggle(anchor) {
      if (renderer.getSelection()?.getSelectedText()) return;
      const key = id();
      if (key) ctx.setGroupExpanded(key, !expanded(), anchor);
    }
  };
}
function descendants(node) {
  const result = [];
  visitEntries(node.children, (entry) => result.push(entry));
  return result;
}
function PendingEntries(props) {
  return createComponent2(Show, {
    get when() {
      return !props.pendingOutside;
    },
    get children() {
      return createComponent2(For, {
        get each() {
          return props.pending;
        },
        children: (ref) => {
          const leaf = createMemo(() => props.entries.find((entry) => entry.type === "part" && entry.ref.messageID === ref.messageID && entry.ref.partID === ref.partID));
          return createComponent2(Show, {
            get when() {
              return leaf();
            },
            children: (item) => createComponent2(EntryAnchor, {
              get entry() {
                return item();
              },
              get children() {
                return props.entry(item());
              }
            })
          });
        }
      });
    }
  });
}
function Children(props) {
  return createComponent2(For, {
    get each() {
      return props.nodes;
    },
    children: (node, index) => {
      return createComponent2(Switch, {
        get children() {
          return [createComponent2(Match, {
            get when() {
              return node.type === "group" ? node : void 0;
            },
            children: (node2) => createComponent2(Group, mergeProps3(props, {
              get node() {
                return node2();
              },
              get level() {
                return props.level + 1;
              },
              pendingOutside: true,
              get imagesOutside() {
                return props.imagesOutside || props.mode === "tool";
              },
              get completed() {
                return props.completed || props.nodes.slice(index() + 1).some((next) => next.type === "group" || !isPending(next.entry, props.pending)) || node2().kind === "reasoning" && reasoningCompleted(node2().children, props.message);
              }
            }))
          }), createComponent2(Match, {
            get when() {
              return node.type === "entry" ? node : void 0;
            },
            children: (node2) => createComponent2(Show, {
              get when() {
                return !isPending(node2().entry, props.pending);
              },
              get children() {
                return createComponent2(Show, {
                  get when() {
                    return props.mode === "thought";
                  },
                  get fallback() {
                    return createComponent2(EntryAnchor, {
                      get entry() {
                        return node2().entry;
                      },
                      get children() {
                        return props.entry(node2().entry, props.mode === "tool" ? false : void 0);
                      }
                    });
                  },
                  get children() {
                    return createComponent2(ThoughtEntry, {
                      get entry() {
                        return node2().entry;
                      },
                      get message() {
                        return props.message;
                      }
                    });
                  }
                });
              }
            })
          })];
        }
      });
    }
  });
}
function ThoughtEntry(props) {
  const theme = useTheme();
  const message = createMemo(() => {
    if (props.entry.type !== "part") return;
    const item = props.message(props.entry.ref.messageID);
    return item?.type === "assistant" ? item : void 0;
  });
  const part = createMemo(() => {
    const item = message();
    if (!item || props.entry.type !== "part") return;
    const part2 = resolvePart(item, props.entry.ref.partID);
    return part2?.type === "reasoning" ? part2 : void 0;
  });
  const content = createMemo(() => {
    const item = part();
    return item ? reasoningContent(item) : "";
  });
  const streaming = () => part()?.time?.completed === void 0 && message()?.time.completed === void 0;
  return createComponent2(Show, {
    get when() {
      return content();
    },
    get children() {
      return createComponent2(EntryAnchor, {
        get entry() {
          return props.entry;
        },
        marginTop: 1,
        get children() {
          var _el$3 = createElement("box");
          setProp(_el$3, "border", ["left"]);
          setProp(_el$3, "paddingLeft", 1);
          insert(_el$3, createComponent2(ReasoningBody, {
            get content() {
              return content();
            },
            get streaming() {
              return streaming();
            },
            get sourceStreaming() {
              return streaming();
            }
          }));
          effect((_p$) => {
            var _v$ = SplitBorder.customBorderChars, _v$2 = theme.decrease(theme.background.raised.base);
            _v$ !== _p$.e && (_p$.e = setProp(_el$3, "customBorderChars", _v$, _p$.e));
            _v$2 !== _p$.t && (_p$.t = setProp(_el$3, "borderColor", _v$2, _p$.t));
            return _p$;
          }, {
            e: void 0,
            t: void 0
          });
          return _el$3;
        }
      });
    }
  });
}
function isPending(entry, pending) {
  return entry.type === "part" && pending.some((ref) => ref.messageID === entry.ref.messageID && ref.partID === entry.ref.partID);
}
function reasoningCompleted(nodes, message) {
  return nodes.every((node) => {
    if (node.type === "group") return reasoningCompleted(node.children, message);
    if (node.entry.type !== "part") return false;
    const item = message(node.entry.ref.messageID);
    if (item?.type !== "assistant") return false;
    const part = resolvePart(item, node.entry.ref.partID);
    return part?.type === "reasoning" && part.time?.completed !== void 0;
  });
}

export { SessionGroupView };
