import { __require as requireSrc } from '../node_modules/.bun/google-auth-library@10.9.1_759ce506b1ed1a42/node_modules/google-auth-library/build/src/index.mjs';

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

var srcExports = requireSrc();

const index = /*#__PURE__*/_mergeNamespaces({
	__proto__: null
}, [srcExports]);

export { index as i };
