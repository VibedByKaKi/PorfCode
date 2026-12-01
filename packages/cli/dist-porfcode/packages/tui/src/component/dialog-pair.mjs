import { useTerminalDimensions, createComponent as createComponent2, createElement, insertNode, createTextNode, insert, effect, setProp } from '../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/index.node.mjs';
import { createSignal, createResource, createMemo, Show, For } from '../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { renderUnicodeCompact } from '../../../util/src/qr.mjs';
import { useClient } from '../context/client.mjs';
import { useTheme } from '../context/theme.mjs';
import { useDialog, DialogLayout, DialogHeader } from '../ui/dialog.mjs';
import { Link } from '../ui/link.mjs';
import { errorMessage } from '../util/error.mjs';
import { TextAttributes2 } from '../../../../node_modules/.bun/@opentui_core@0.9.12_eff4d38d6a4a2cd9/node_modules/@opentui/core/chunk-node-2kafthqr.mjs';

function DialogPair() {
  const client = useClient();
  const dialog = useDialog();
  const dimensions = useTerminalDimensions();
  const theme = useTheme().surface("dialog");
  const [loadError, setLoadError] = createSignal();
  dialog.setSize("large");
  dialog.setCentered(true);
  const [info] = createResource(() => Promise.all([client.api.server.info(), client.api.server.pair()]).then(([server, pairing]) => {
    const link = (url) => new URL(`/auth/connect/${pairing.code}`, url).href;
    const local = server.urls[0] ? new URL(server.urls[0]) : void 0;
    if (local) local.hostname = "localhost";
    return {
      links: server.urls.map(link),
      localhost: local ? link(local.href) : void 0,
      minutes: Math.round(pairing.expires_in / 60),
      loopback: server.urls.some((url) => ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
    };
  }).catch((error) => {
    setLoadError(error);
    return void 0;
  }));
  const horizontal = createMemo(() => dimensions().width >= 96);
  const content = () => {
    const value = info();
    if (!value) return;
    return (() => {
      var _el$ = createElement("box"), _el$2 = createElement("box"), _el$3 = createElement("text"), _el$4 = createTextNode(`Open a link to connect. Links work once and expire in `), _el$5 = createTextNode(` minutes.`), _el$6 = createElement("box"), _el$7 = createElement("text"), _el$1 = createElement("box");
      insertNode(_el$, _el$2);
      insertNode(_el$, _el$1);
      setProp(_el$, "gap", 2);
      insertNode(_el$2, _el$3);
      insertNode(_el$2, _el$6);
      setProp(_el$2, "flexShrink", 0);
      setProp(_el$2, "gap", 1);
      insertNode(_el$3, _el$4);
      insertNode(_el$3, _el$5);
      setProp(_el$3, "wrapMode", "word");
      insert(_el$3, () => value.minutes, _el$5);
      insert(_el$2, createComponent2(Show, {
        get when() {
          return value.localhost;
        },
        children: (url) => (() => {
          var _el$10 = createElement("box"), _el$11 = createElement("text");
          insertNode(_el$10, _el$11);
          insertNode(_el$11, createTextNode(`This device`));
          insert(_el$10, createComponent2(Link, {
            get href() {
              return url();
            },
            get fg() {
              return theme.text.base;
            },
            get children() {
              return url();
            }
          }), null);
          effect((_$p) => setProp(_el$11, "fg", theme.text.muted, _$p));
          return _el$10;
        })()
      }), _el$6);
      insertNode(_el$6, _el$7);
      insertNode(_el$7, createTextNode(`Links`));
      insert(_el$6, createComponent2(For, {
        get each() {
          return value.links;
        },
        children: (url) => createComponent2(Link, {
          href: url,
          get fg() {
            return theme.text.base;
          },
          children: url
        })
      }), null);
      insert(_el$2, createComponent2(Show, {
        get when() {
          return value.loopback;
        },
        get children() {
          var _el$9 = createElement("text");
          insertNode(_el$9, createTextNode(`Run \`opencode service set hostname 0.0.0.0\` to access the service remotely.`));
          setProp(_el$9, "wrapMode", "word");
          effect((_$p) => setProp(_el$9, "fg", theme.text.muted, _$p));
          return _el$9;
        }
      }), null);
      setProp(_el$1, "flexShrink", 0);
      insert(_el$1, createComponent2(Show, {
        get when() {
          return value.links[0];
        },
        children: (url) => (() => {
          var _el$13 = createElement("text");
          insert(_el$13, () => renderUnicodeCompact(url(), {
            border: 1
          }));
          effect((_$p) => setProp(_el$13, "fg", theme.text.base, _$p));
          return _el$13;
        })()
      }));
      effect((_p$) => {
        var _v$ = horizontal() ? "row" : "column", _v$2 = horizontal() ? "flex-start" : "center", _v$3 = horizontal() ? 29 : "100%", _v$4 = theme.text.muted, _v$5 = theme.text.muted, _v$6 = horizontal() ? void 0 : "100%", _v$7 = horizontal() ? 1 : 0, _v$8 = horizontal() ? "flex-end" : "center";
        _v$ !== _p$.e && (_p$.e = setProp(_el$, "flexDirection", _v$, _p$.e));
        _v$2 !== _p$.t && (_p$.t = setProp(_el$, "alignItems", _v$2, _p$.t));
        _v$3 !== _p$.a && (_p$.a = setProp(_el$2, "width", _v$3, _p$.a));
        _v$4 !== _p$.o && (_p$.o = setProp(_el$3, "fg", _v$4, _p$.o));
        _v$5 !== _p$.i && (_p$.i = setProp(_el$7, "fg", _v$5, _p$.i));
        _v$6 !== _p$.n && (_p$.n = setProp(_el$1, "width", _v$6, _p$.n));
        _v$7 !== _p$.s && (_p$.s = setProp(_el$1, "flexGrow", _v$7, _p$.s));
        _v$8 !== _p$.h && (_p$.h = setProp(_el$1, "alignItems", _v$8, _p$.h));
        return _p$;
      }, {
        e: void 0,
        t: void 0,
        a: void 0,
        o: void 0,
        i: void 0,
        n: void 0,
        s: void 0,
        h: void 0
      });
      return _el$;
    })();
  };
  return createComponent2(DialogLayout, {
    get header() {
      return createComponent2(DialogHeader, {
        title: "Pair"
      });
    },
    get children() {
      return createComponent2(Show, {
        get when() {
          return loadError();
        },
        get fallback() {
          return createComponent2(Show, {
            get when() {
              return info();
            },
            get fallback() {
              return (() => {
                var _el$14 = createElement("text");
                insertNode(_el$14, createTextNode(`Loading server information…`));
                effect((_$p) => setProp(_el$14, "fg", theme.text.muted, _$p));
                return _el$14;
              })();
            },
            get children() {
              return createComponent2(Show, {
                get when() {
                  return dimensions().height >= 36;
                },
                get fallback() {
                  return (() => {
                    var _el$16 = createElement("scrollbox");
                    setProp(_el$16, "scrollbarOptions", {
                      visible: false
                    });
                    insert(_el$16, content);
                    effect((_$p) => setProp(_el$16, "height", Math.max(8, dimensions().height - Math.floor(dimensions().height / 4) - 6), _$p));
                    return _el$16;
                  })();
                },
                get children() {
                  return content();
                }
              });
            }
          });
        },
        children: (error) => (() => {
          var _el$17 = createElement("box"), _el$18 = createElement("text"), _el$20 = createElement("text"), _el$21 = createElement("text");
          insertNode(_el$17, _el$18);
          insertNode(_el$17, _el$20);
          insertNode(_el$17, _el$21);
          insertNode(_el$18, createTextNode(`Could not load server information`));
          insert(_el$20, () => errorMessage(error()));
          insertNode(_el$21, createTextNode(`Close and reopen Pair to try again.`));
          effect((_p$) => {
            var _v$9 = theme.text.feedback.error.base, _v$0 = TextAttributes2.BOLD, _v$1 = theme.text.muted, _v$10 = theme.text.muted;
            _v$9 !== _p$.e && (_p$.e = setProp(_el$18, "fg", _v$9, _p$.e));
            _v$0 !== _p$.t && (_p$.t = setProp(_el$18, "attributes", _v$0, _p$.t));
            _v$1 !== _p$.a && (_p$.a = setProp(_el$20, "fg", _v$1, _p$.a));
            _v$10 !== _p$.o && (_p$.o = setProp(_el$21, "fg", _v$10, _p$.o));
            return _p$;
          }, {
            e: void 0,
            t: void 0,
            a: void 0,
            o: void 0
          });
          return _el$17;
        })()
      });
    }
  });
}

export { DialogPair };
