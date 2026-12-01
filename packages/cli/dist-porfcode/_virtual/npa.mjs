import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requireNpa } from '../node_modules/.bun/npm-package-arg@13.0.2/node_modules/npm-package-arg/lib/npa.mjs';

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

var npaExports = requireNpa();
const npa = /*@__PURE__*/getDefaultExportFromCjs(npaExports);

const npa$1 = /*#__PURE__*/_mergeNamespaces({
	__proto__: null,
	default: npa
}, [npaExports]);

export { npa as default, npa$1 as n };
