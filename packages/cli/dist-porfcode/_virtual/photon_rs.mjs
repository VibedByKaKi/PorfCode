import { getDefaultExportFromCjs } from './_commonjsHelpers.mjs';
import { __require as requirePhoton_rs } from '../node_modules/.bun/@silvia-odwyer_photon-node@0.3.4/node_modules/@silvia-odwyer/photon-node/photon_rs.mjs';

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

var photon_rsExports = requirePhoton_rs();
const photon_rs = /*@__PURE__*/getDefaultExportFromCjs(photon_rsExports);

const photon_rs$1 = /*#__PURE__*/_mergeNamespaces({
	__proto__: null,
	default: photon_rs
}, [photon_rsExports]);

export { photon_rs as default, photon_rs$1 as p };
