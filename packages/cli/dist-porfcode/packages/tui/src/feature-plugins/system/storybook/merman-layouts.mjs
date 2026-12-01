import { createComponent as createComponent2, useTerminalDimensions, createElement, setProp, insert, insertNode, effect } from '../../../../../../node_modules/.bun/@opentui_solid@0.9.12_955bd0e0a59cdfb4/node_modules/@opentui/solid/index.mjs';
import { createSignal, createMemo, Show } from '../../../../../../node_modules/.bun/solid-js@1.9.17/node_modules/solid-js/dist/solid.mjs';
import { useTheme, useThemes } from '../../../context/theme.mjs';
import { usePlugin } from '../../../plugin/context.mjs';
import { StoryFooter } from './footer.mjs';

const fixtures = [{
  id: "deployment",
  title: "Deployment architecture",
  source: `flowchart LR
  Client[OpenCode client]

  subgraph CF[Cloudflare]
    DNS[opencode.ai]
    Web[Console frontend Worker]
    Proxy[Console API proxy Worker]
    Infer[inference-next Worker]
    KV[Model registry KV]
    Redis[Upstash Redis]
    Logs[Axiom / Cloudflare logs]
    Lake[Pipeline to R2 data lake]
  end

  subgraph AWS[AWS]
    EKS[EKS cluster]
    API[Console API pod<br/>1 replica]
    OTEL[OTel collector]
    ECR[ECR]
  end

  DB[(PlanetScale)]
  Models[Anthropic / OpenAI / other providers]

  Client -->|/inference/*| DNS --> Infer
  Client -->|/console/*| DNS --> Web
  Web -->|/console/api, /auth, etc.| Proxy
  Proxy -->|Cloudflare VPC service| API
  Infer -->|public DATABASE_URL| DB
  Infer --> KV
  Infer --> Redis
  Infer --> Models
  Infer --> Logs
  Infer --> Lake
  API -->|private DATABASE_AWS_URL| DB
  API --> OTEL
  ECR --> API`
}, {
  id: "nested-flow",
  title: "Nested directed groups",
  source: `flowchart LR
  Input([Input]) --> Parse
  subgraph Outer[Outer orchestration]
    direction RL
    subgraph Inner[Inner pipeline]
      direction TD
      Parse[Parse request] --> Validate{Valid?}
      Validate -->|yes| Cache[(Cache)]
      Cache -->|stale| Validate
    end
    Validate --> Dispatch[[Dispatch work]]
    Dispatch -->|requeue| Parse
  end
  Dispatch -. result .-> Output([Output])
  Output -->|audit| Cache`
}, {
  id: "state-feedback",
  title: "Dense state feedback",
  source: `stateDiagram-v2
  direction TB
  [*] --> Root
  Root --> Alpha: dispatch alpha
  Root --> Beta: dispatch beta
  Alpha --> Merge: alpha complete
  Beta --> Merge: beta complete
  Merge --> Alpha: retry alpha
  Merge --> Beta: retry beta
  Merge --> [*]: finish
  note right of Merge
    Retries preserve the original request
    and remain visible after compaction
  end note`
}, {
  id: "state-composite",
  title: "Nested composite lifecycle",
  source: `stateDiagram-v2
  direction LR
  state Session {
    [*] --> Open
    state Open {
      [*] --> Clean
      Clean --> Dirty: edit
      Dirty --> Clean: save
    }
    Open --> Closing: request close
    Closing --> Open: cancel
    Closing --> [*]: closed
    note right of Dirty: unsaved changes
  }
  [*] --> Session: hydrate
  Session --> [*]: release`
}];
function MermanLayoutsStory(props) {
  const dimensions = useTerminalDimensions();
  const theme = useTheme();
  const themes = useThemes();
  const plugins = usePlugin();
  const [selected, setSelected] = createSignal(0);
  const [generation, setGeneration] = createSignal(0);
  const fixture = createMemo(() => fixtures[selected()]);
  const rendered = createMemo(() => ({
    fixture: fixture(),
    generation: generation()
  }));
  const markdown = createMemo(() => `\`\`\`mermaid
${fixture().source}
\`\`\``);
  const move = (offset) => setSelected((current) => (current + offset + fixtures.length) % fixtures.length);
  props.context.keymap.layer(() => ({
    commands: [{
      bind: "escape",
      title: "Back to storybook",
      group: "Storybook",
      run: () => props.context.ui.router.navigate({
        type: "plugin",
        name: "storybook"
      })
    }, {
      bind: "left,k",
      title: "Previous fixture",
      group: "Storybook",
      run: () => move(-1)
    }, {
      bind: "right,j",
      title: "Next fixture",
      group: "Storybook",
      run: () => move(1)
    }, {
      bind: "r",
      title: "Reset fixture",
      group: "Storybook",
      run: () => {
        setSelected(0);
        setGeneration((current) => current + 1);
      }
    }]
  }));
  return (() => {
    var _el$ = createElement("box");
    setProp(_el$, "flexDirection", "column");
    insert(_el$, createComponent2(Show, {
      get when() {
        return rendered();
      },
      keyed: true,
      children: (item) => (() => {
        var _el$2 = createElement("scrollbox"), _el$3 = createElement("box"), _el$4 = createElement("text"), _el$5 = createElement("text"), _el$6 = createElement("box"), _el$7 = createElement("markdown");
        insertNode(_el$2, _el$3);
        setProp(_el$2, "flexGrow", 1);
        setProp(_el$2, "minHeight", 0);
        setProp(_el$2, "viewportOptions", {
          paddingRight: 1
        });
        insertNode(_el$3, _el$4);
        insertNode(_el$3, _el$5);
        insertNode(_el$3, _el$6);
        insertNode(_el$3, _el$7);
        setProp(_el$3, "paddingLeft", 2);
        setProp(_el$3, "paddingRight", 2);
        setProp(_el$3, "paddingTop", 1);
        setProp(_el$3, "flexDirection", "column");
        insert(_el$4, () => item.fixture.title);
        insert(_el$5, () => item.fixture.id);
        setProp(_el$6, "height", 1);
        setProp(_el$7, "width", "100%");
        setProp(_el$7, "tableOptions", {
          style: "grid",
          cellPaddingX: 1
        });
        setProp(_el$7, "conceal", true);
        effect((_p$) => {
          var _v$4 = theme.text.base, _v$5 = theme.text.muted, _v$6 = themes.currentSyntax(), _v$7 = markdown(), _v$8 = theme.markdown.text, _v$9 = theme.background.base, _v$0 = plugins.markdown();
          _v$4 !== _p$.e && (_p$.e = setProp(_el$4, "fg", _v$4, _p$.e));
          _v$5 !== _p$.t && (_p$.t = setProp(_el$5, "fg", _v$5, _p$.t));
          _v$6 !== _p$.a && (_p$.a = setProp(_el$7, "syntaxStyle", _v$6, _p$.a));
          _v$7 !== _p$.o && (_p$.o = setProp(_el$7, "content", _v$7, _p$.o));
          _v$8 !== _p$.i && (_p$.i = setProp(_el$7, "fg", _v$8, _p$.i));
          _v$9 !== _p$.n && (_p$.n = setProp(_el$7, "bg", _v$9, _p$.n));
          _v$0 !== _p$.s && (_p$.s = setProp(_el$7, "renderBlock", _v$0, _p$.s));
          return _p$;
        }, {
          e: void 0,
          t: void 0,
          a: void 0,
          o: void 0,
          i: void 0,
          n: void 0,
          s: void 0
        });
        return _el$2;
      })()
    }), null);
    insert(_el$, createComponent2(StoryFooter, {
      get context() {
        return props.context;
      },
      title: "storybook / Mermaid layouts",
      get details() {
        return [`${selected() + 1}/${fixtures.length}`, fixture().id, `${dimensions().width}x${dimensions().height}`];
      },
      controls: [{
        shortcut: "j/k or ←/→",
        label: "fixture"
      }, {
        shortcut: "r",
        label: "reset"
      }, {
        shortcut: "esc",
        label: "back"
      }]
    }), null);
    effect((_p$) => {
      var _v$ = dimensions().width, _v$2 = dimensions().height, _v$3 = theme.background.base;
      _v$ !== _p$.e && (_p$.e = setProp(_el$, "width", _v$, _p$.e));
      _v$2 !== _p$.t && (_p$.t = setProp(_el$, "height", _v$2, _p$.t));
      _v$3 !== _p$.a && (_p$.a = setProp(_el$, "backgroundColor", _v$3, _p$.a));
      return _p$;
    }, {
      e: void 0,
      t: void 0,
      a: void 0
    });
    return _el$;
  })();
}
const mermanLayoutsStory = {
  id: "merman-layouts",
  title: "Mermaid layouts",
  render: (context) => createComponent2(MermanLayoutsStory, {
    context
  })
};

export { mermanLayoutsStory };
