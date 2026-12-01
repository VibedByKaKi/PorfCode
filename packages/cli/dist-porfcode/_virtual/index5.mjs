import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireSrc } from '../node_modules/.bun/@opentelemetry_context-async-hooks@2.8.0_460773ef8ff1e07c/node_modules/@opentelemetry/context-async-hooks/build/src/index.mjs';

function _mergeNamespaces(n, m) {
	for (var i = 0; i < m.length; i++) {
		const e = m[i];
		if (typeof e !== 'string' && !Array.isArray(e)) { for (const k in e) {
			if (k !== 'default' && !(k in n)) {
				const d = Object.getOwnPropertyDescriptor(e, k);
				if (d) {
					Object.defineProperty(n, k, d.get ? d : {
						enumerable: true,
						get: () => e[k]
					});
				}
			}
		} }
	}
	return Object.freeze(Object.defineProperty(n, Symbol.toStringTag, { value: 'Module' }));
}

var srcExports = /*@__PURE__*/ requireSrc();
const index = /*@__PURE__*/getDefaultExportFromCjs(srcExports);

const index$1 = /*#__PURE__*/_mergeNamespaces({
	__proto__: null,
	default: index
}, [srcExports]);

export { index as default, index$1 as i };
