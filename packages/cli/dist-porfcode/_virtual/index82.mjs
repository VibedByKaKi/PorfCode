import { __require as requireDist } from '../node_modules/.bun/https-proxy-agent@7.0.6_759ce506b1ed1a42/node_modules/https-proxy-agent/dist/index.mjs';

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

var distExports = requireDist();

const index = /*#__PURE__*/_mergeNamespaces({
	__proto__: null
}, [distExports]);

export { distExports as d, index as i };
