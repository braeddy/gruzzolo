// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-green; icon-glyph: piggy-bank;

// AuraGruzzolo per la schermata Home. File creato da «npm run widget»: non modificarlo a mano.
// Il codice di sincronizzazione non va scritto qui: lo chiede lo script la prima volta.

var AuraGruzzolo = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
	// src/lib/crypto.ts
	var alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
	/** toglie spazi e trattini, corregge le lettere che si confondono (O→0, I/L→1) */
	function normalizeCode(input) {
		return input.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
	}
	/** i 20 (o 15) byte scritti nel codice: da qui nascono le chiavi, anche nel widget (`src/widget/`) */
	function codeBytes(code) {
		let bits = "";
		for (const ch of code) {
			const v = alphabet.indexOf(ch);
			if (v < 0) throw new Error("Il codice contiene caratteri non validi.");
			bits += v.toString(2).padStart(5, "0");
		}
		return new Uint8Array(Array.from({ length: Math.floor(bits.length / 8) }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8), 2)));
	}
	// src/lib/dates.ts
	function toDay(d) {
		const m = String(d.getMonth() + 1).padStart(2, "0");
		const day = String(d.getDate()).padStart(2, "0");
		return `${d.getFullYear()}-${m}-${day}`;
	}
	function today() {
		return toDay(/* @__PURE__ */ new Date());
	}
	function fromDay(day) {
		const [y, m, d] = day.split("-").map(Number);
		return new Date(y, m - 1, d);
	}
	function addDays(day, n) {
		const d = fromDay(day);
		d.setDate(d.getDate() + n);
		return toDay(d);
	}
	/** aggiunge mesi tenendo il giorno (31 gennaio + 1 mese = 28/29 febbraio) */
	function addMonths(day, n) {
		const d = fromDay(day);
		const wanted = d.getDate();
		d.setDate(1);
		d.setMonth(d.getMonth() + n);
		const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
		d.setDate(Math.min(wanted, last));
		return toDay(d);
	}
	/** 'AAAA-MM' */
	function monthOf(day) {
		return day.slice(0, 7);
	}
	function shiftMonth(month, n) {
		return monthOf(addMonths(`${month}-01`, n));
	}
	function endOfMonth(month) {
		const [y, m] = month.split("-").map(Number);
		return toDay(new Date(y, m, 0));
	}
	function daysInMonth(month) {
		return Number(endOfMonth(month).slice(8));
	}
	function daysBetween(a, b) {
		return Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 864e5);
	}
	var monthFmt = new Intl.DateTimeFormat("it-IT", {
		month: "long",
		year: "numeric"
	});
	new Intl.DateTimeFormat("it-IT", { month: "short" });
	new Intl.DateTimeFormat("it-IT", {
		weekday: "long",
		day: "numeric",
		month: "long"
	});
	new Intl.DateTimeFormat("it-IT", {
		day: "numeric",
		month: "short"
	});
	var fullFmt = new Intl.DateTimeFormat("it-IT", {
		day: "numeric",
		month: "long",
		year: "numeric"
	});
	/** "ottobre 2026" */
	function monthLabel(month) {
		return monthFmt.format(fromDay(`${month}-01`));
	}
	/** "ad agosto 2027", "a marzo 2027" */
	function atMonth(month) {
		const label = monthLabel(month);
		return /^[ao]/.test(label) ? `ad ${label}` : `a ${label}`;
	}
	/** "26 ottobre 2026" */
	function fullDate(day) {
		return fullFmt.format(fromDay(day));
	}
	// node_modules/@noble/ciphers/utils.js
	/*! noble-ciphers - MIT License (c) 2023 Paul Miller (paulmillr.com) */
	/**
	* Checks if something is Uint8Array. Be careful: nodejs Buffer will return true.
	* @param a - Value to inspect.
	* @returns `true` when the value is a Uint8Array view, including Node's `Buffer`.
	* @example
	* Guards a value before treating it as raw key material.
	*
	* ```ts
	* isBytes(new Uint8Array());
	* ```
	*/
	function isBytes$1(a) {
		return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
	}
	var atitle$1 = (title) => title ? `"${title}" ` : "";
	/**
	* Asserts something is a non-negative safe integer.
	* @param n - Value to validate.
	* @returns The validated number.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validates a non-negative length or counter.
	*
	* ```ts
	* anumber(1);
	* ```
	*/
	function anumber$1(n, title = "") {
		if (typeof n !== "number") throw new TypeError(atitle$1(title) + "expected number, got " + typeof n);
		if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(atitle$1(title) + "expected integer >= 0, got " + n);
		return n;
	}
	/**
	* Asserts something is Uint8Array.
	* @param value - Value to validate.
	* @param length - Expected byte length.
	* @param title - Optional label used in error messages.
	* @returns The validated byte array.
	* On Node, `Buffer` is accepted too because it is a Uint8Array view.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument lengths. {@link RangeError}
	* @example
	* Validates a fixed-length nonce or key buffer.
	*
	* ```ts
	* abytes(new Uint8Array([1, 2]), 2);
	* ```
	*/
	function abytes$1(value, length, title = "") {
		if (isBytes$1(value) && (length === void 0 || value.length === length)) return value;
		if (length !== void 0) anumber$1(length, "length");
		const bytes = isBytes$1(value);
		const ofLen = length !== void 0 ? ` of length ${length}` : "";
		const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
		const message = atitle$1(title) + "expected Uint8Array" + ofLen + ", got " + got;
		if (!bytes) throw new TypeError(message);
		throw new RangeError(message);
	}
	/**
	* Zeroizes typed arrays in place.
	* Warning: JS provides no guarantees.
	* @param arrays - Arrays to wipe.
	* @example
	* Wipes a temporary key buffer after use.
	*
	* ```ts
	* const bytes = new Uint8Array([1]);
	* clean(bytes);
	* ```
	*/
	function clean$1(...arrays) {
		for (let i = 0; i < arrays.length; i++) arrays[i].fill(0);
	}
	/**
	* Whether the current platform is little-endian.
	* Most are; some IBM systems are not.
	*/
	var isLE = /* @__PURE__ */ (() => new Uint8Array(new Uint32Array([287454020]).buffer)[0] === 68)();
	/**
	* Reverses byte order of one 32-bit word.
	* @param word - Unsigned 32-bit word to swap.
	* @returns The same word with bytes reversed.
	* @example
	* Swaps a big-endian word into little-endian byte order.
	*
	* ```ts
	* byteSwap(0x11223344);
	* ```
	*/
	function byteSwap(word) {
		return word << 24 & 4278190080 | word << 8 & 16711680 | word >>> 8 & 65280 | word >>> 24 & 255;
	}
	/**
	* Compares two byte arrays in kinda constant time once lengths already match.
	* @param a - First byte array.
	* @param b - Second byte array.
	* @returns `true` when the arrays contain the same bytes. Different lengths still return early.
	* @example
	* Compares an expected authentication tag with the received one.
	*
	* ```ts
	* equalBytes(new Uint8Array([1]), new Uint8Array([1]));
	* ```
	*/
	function equalBytes(a, b) {
		a = abytes$1(a);
		b = abytes$1(b);
		if (a.length !== b.length) return false;
		let diff = 0;
		for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
		return diff === 0;
	}
	/**
	* Rejects byte arguments that a cipher constructor would otherwise leave unauthenticated.
	* @param args - Constructor arguments to inspect.
	* @param withAAD - Whether the constructor accepts a single AAD argument.
	* @param start - Index of the first unused argument.
	* @throws If any unused argument is a byte array. {@link TypeError}
	* @example
	* Check for unexpected AAD after the nonce of a stream cipher.
	* ```ts
	* import { _checkExtraAAD } from '@noble/ciphers/utils.js';
	* const nonce = new Uint8Array(12);
	* _checkExtraAAD([nonce], false, 1);
	* ```
	*/
	function _checkExtraAAD(args, withAAD, start = 0) {
		for (let i = start; i < args.length; i++) if (isBytes$1(args[i])) throw new TypeError(withAAD ? "AAD expected as a single argument" : "AAD not supported");
	}
	function _consumeEncryption(consumed) {
		if (!consumed) return true;
		const error = /* @__PURE__ */ new Error("cannot encrypt() twice with same key + nonce");
		Object.defineProperty(error, "code", { value: "ERR_CIPHER_ENCRYPT_TWICE" });
		throw error;
	}
	/**
	* Wraps a cipher: validates args, ensures encrypt() can only be called once.
	* Used internally by the exported cipher constructors.
	* Output-buffer support is inferred from the wrapped `encrypt` / `decrypt`
	* arity (`fn.length === 2`), so wrapped output-capable methods must use a normal
	* second parameter, not a default/rest parameter. AAD support is explicit in
	* `params.withAAD`; optional AAD starts after the nonce slot when one is present.
	* @__NO_SIDE_EFFECTS__
	* @param params - Static cipher metadata. See {@link CipherParams}.
	* @param constructor - Cipher constructor.
	* @returns Wrapped constructor with validation.
	*/
	var wrapCipher = (params, constructor) => {
		function wrappedCipher(key, ...args) {
			abytes$1(key, void 0, "key");
			if (params.nonceLength !== void 0) {
				const nonce = args[0];
				abytes$1(nonce, params.varSizeNonce ? void 0 : params.nonceLength, "nonce");
				args[0] = copyBytes(nonce);
			}
			const tagl = params.tagLength;
			const aadStart = params.nonceLength !== void 0 ? 1 : 0;
			if (!params.withAAD) _checkExtraAAD(args, false, aadStart);
			if (params.withAAD && args[aadStart] !== void 0) abytes$1(args[aadStart], void 0, "AAD");
			const cipher = constructor(key, ...args);
			const checkOutput = (fnLength, output) => {
				if (output !== void 0) {
					if (fnLength !== 2) throw new TypeError("cipher output not supported");
					abytes$1(output, void 0, "output");
				}
			};
			let consumed = false;
			return {
				encrypt(data, output) {
					consumed = _consumeEncryption(consumed);
					abytes$1(data, void 0, "data");
					checkOutput(cipher.encrypt.length, output);
					return cipher.encrypt(data, output);
				},
				decrypt(data, output) {
					abytes$1(data, void 0, "data");
					if (tagl && data.length < tagl) throw new Error("\"ciphertext\" expected length >= tagLength=" + tagl);
					checkOutput(cipher.decrypt.length, output);
					return cipher.decrypt(data, output);
				}
			};
		}
		Object.assign(wrappedCipher, params);
		return wrappedCipher;
	};
	/**
	* Copies bytes into a new Uint8Array.
	* @param bytes - Bytes to copy.
	* @returns Copied byte array.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Copies input into an aligned Uint8Array before block processing.
	*
	* ```ts
	* copyBytes(new Uint8Array([1, 2]));
	* ```
	*/
	function copyBytes(bytes) {
		abytes$1(bytes);
		const res = new Uint8Array(bytes.length);
		res.set(bytes);
		return res;
	}
	// node_modules/@noble/ciphers/_polyval.js
	var BLOCK_SIZE$1 = 16;
	var BIG_THRESHOLD = 512;
	var R8 = /* @__PURE__ */ (() => {
		const t = /* @__PURE__ */ new Int32Array(256);
		for (let i = 0; i < 256; i++) {
			let r = 0;
			for (let b = 0; b < 8; b++) if (i & 1 << b) r ^= 3774873600 >>> 7 - b;
			t[i] = r;
		}
		return t;
	})();
	var W0 = /* @__PURE__ */ new Int32Array(1024);
	var W1 = /* @__PURE__ */ new Int32Array(1024);
	var W2 = /* @__PURE__ */ new Int32Array(1024);
	var W3 = /* @__PURE__ */ new Int32Array(1024);
	var ST = /* @__PURE__ */ new Int32Array(4);
	var PAD = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE$1);
	var be32 = (b, i) => b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3];
	var rbe32 = (b, i) => b[i + 3] << 24 | b[i + 2] << 16 | b[i + 1] << 8 | b[i];
	var putBE32 = (o, off, v) => {
		o[off] = v >>> 24;
		o[off + 1] = v >>> 16;
		o[off + 2] = v >>> 8;
		o[off + 3] = v;
	};
	function fillTables(w0, w1, w2, w3, tables, bits, h0, h1, h2, h3) {
		const n = 1 << bits;
		for (let t = 0; t < tables; t++) {
			const off = t * n;
			w0[off] = 0;
			w1[off] = 0;
			w2[off] = 0;
			w3[off] = 0;
			for (let bit = n >>> 1; bit >= 1; bit >>>= 1) {
				const idx = off + bit;
				w0[idx] = h0;
				w1[idx] = h1;
				w2[idx] = h2;
				w3[idx] = h3;
				const m = -(h3 & 1);
				h3 = h3 >>> 1 | h2 << 31;
				h2 = h2 >>> 1 | h1 << 31;
				h1 = h1 >>> 1 | h0 << 31;
				h0 = h0 >>> 1 ^ 3774873600 & m;
			}
			for (let i = 2; i < n; i <<= 1) {
				const bi = off + i;
				const b0 = w0[bi];
				const b1 = w1[bi];
				const b2 = w2[bi];
				const b3 = w3[bi];
				for (let j = 1; j < i; j++) {
					const ji = off + j;
					const di = bi + j;
					w0[di] = b0 ^ w0[ji];
					w1[di] = b1 ^ w1[ji];
					w2[di] = b2 ^ w2[ji];
					w3[di] = b3 ^ w3[ji];
				}
			}
		}
	}
	function mulBlock(w0, w1, w2, w3, big, s0, s1, s2, s3) {
		let z0 = 0;
		let z1 = 0;
		let z2 = 0;
		let z3 = 0;
		for (let wi = 3; wi >= 0; wi--) {
			let w = wi === 3 ? s3 : wi === 2 ? s2 : wi === 1 ? s1 : s0;
			if (big) {
				if (wi < 3) {
					const a = z3;
					z3 = z2;
					z2 = z1;
					z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
					z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
				}
				const i0 = w >>> 24;
				const i1 = (w >>> 16 & 255) + 256;
				const i2 = (w >>> 8 & 255) + 512;
				const i3 = (w & 255) + 768;
				z0 ^= w0[i0] ^ w0[i1] ^ w0[i2] ^ w0[i3];
				z1 ^= w1[i0] ^ w1[i1] ^ w1[i2] ^ w1[i3];
				z2 ^= w2[i0] ^ w2[i1] ^ w2[i2] ^ w2[i3];
				z3 ^= w3[i0] ^ w3[i1] ^ w3[i2] ^ w3[i3];
			} else for (let k = 0; k < 4; k++) {
				const r = R8[z3 & 255];
				z3 = z3 >>> 8 | z2 << 24;
				z2 = z2 >>> 8 | z1 << 24;
				z1 = z1 >>> 8 | z0 << 24;
				z0 = z0 >>> 8 ^ r;
				const hi = w >>> 4 & 15;
				const lo = (w & 15) + 16;
				z0 ^= w0[hi] ^ w0[lo];
				z1 ^= w1[hi] ^ w1[lo];
				z2 ^= w2[hi] ^ w2[lo];
				z3 ^= w3[hi] ^ w3[lo];
				w >>>= 8;
			}
		}
		ST[0] = z0;
		ST[1] = z1;
		ST[2] = z2;
		ST[3] = z3;
	}
	function qm8ScratchBlocks(data, fullBytes, rev) {
		let s0 = ST[0], s1 = ST[1], s2 = ST[2], s3 = ST[3];
		if (!rev) for (let p = 0; p < fullBytes; p += 16) {
			let i0 = s3 >>> 24 ^ data[p + 12], i1 = ((s3 >>> 16 ^ data[p + 13]) & 255) + 256;
			let i2 = ((s3 >>> 8 ^ data[p + 14]) & 255) + 512, i3 = ((s3 ^ data[p + 15]) & 255) + 768;
			let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
			let a = z3;
			z3 = z2;
			z2 = z1;
			z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
			z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
			i0 = s2 >>> 24 ^ data[p + 8];
			i1 = ((s2 >>> 16 ^ data[p + 9]) & 255) + 256;
			i2 = ((s2 >>> 8 ^ data[p + 10]) & 255) + 512;
			i3 = ((s2 ^ data[p + 11]) & 255) + 768;
			z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
			z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
			z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
			a = z3;
			z3 = z2;
			z2 = z1;
			z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
			z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
			i0 = s1 >>> 24 ^ data[p + 4];
			i1 = ((s1 >>> 16 ^ data[p + 5]) & 255) + 256;
			i2 = ((s1 >>> 8 ^ data[p + 6]) & 255) + 512;
			i3 = ((s1 ^ data[p + 7]) & 255) + 768;
			z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
			z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
			z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
			a = z3;
			z3 = z2;
			z2 = z1;
			z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
			z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
			i0 = s0 >>> 24 ^ data[p];
			i1 = ((s0 >>> 16 ^ data[p + 1]) & 255) + 256;
			i2 = ((s0 >>> 8 ^ data[p + 2]) & 255) + 512;
			i3 = ((s0 ^ data[p + 3]) & 255) + 768;
			s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
			s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
			s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
		}
		else for (let p = 0; p < fullBytes; p += 16) {
			let i0 = s3 >>> 24 ^ data[p + 3], i1 = ((s3 >>> 16 ^ data[p + 2]) & 255) + 256;
			let i2 = ((s3 >>> 8 ^ data[p + 1]) & 255) + 512, i3 = ((s3 ^ data[p]) & 255) + 768;
			let z0 = W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3], z1 = W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			let z2 = W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3], z3 = W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
			let a = z3;
			z3 = z2;
			z2 = z1;
			z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
			z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
			i0 = s2 >>> 24 ^ data[p + 7];
			i1 = ((s2 >>> 16 ^ data[p + 6]) & 255) + 256;
			i2 = ((s2 >>> 8 ^ data[p + 5]) & 255) + 512;
			i3 = ((s2 ^ data[p + 4]) & 255) + 768;
			z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
			z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
			z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
			a = z3;
			z3 = z2;
			z2 = z1;
			z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
			z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
			i0 = s1 >>> 24 ^ data[p + 11];
			i1 = ((s1 >>> 16 ^ data[p + 10]) & 255) + 256;
			i2 = ((s1 >>> 8 ^ data[p + 9]) & 255) + 512;
			i3 = ((s1 ^ data[p + 8]) & 255) + 768;
			z0 ^= W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
			z1 ^= W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			z2 ^= W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
			z3 ^= W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
			a = z3;
			z3 = z2;
			z2 = z1;
			z1 = z0 ^ a << 31 ^ a << 30 ^ a << 25;
			z0 = a ^ a >>> 1 ^ a >>> 2 ^ a >>> 7;
			i0 = s0 >>> 24 ^ data[p + 15];
			i1 = ((s0 >>> 16 ^ data[p + 14]) & 255) + 256;
			i2 = ((s0 >>> 8 ^ data[p + 13]) & 255) + 512;
			i3 = ((s0 ^ data[p + 12]) & 255) + 768;
			s0 = z0 ^ W0[i0] ^ W0[i1] ^ W0[i2] ^ W0[i3];
			s1 = z1 ^ W1[i0] ^ W1[i1] ^ W1[i2] ^ W1[i3];
			s2 = z2 ^ W2[i0] ^ W2[i1] ^ W2[i2] ^ W2[i3];
			s3 = z3 ^ W3[i0] ^ W3[i1] ^ W3[i2] ^ W3[i3];
		}
		ST[0] = s0;
		ST[1] = s1;
		ST[2] = s2;
		ST[3] = s3;
	}
	/**
	* Initializes the shared GHASH/POLYVAL scratch tables from four BE key words.
	* Callers MUST pair with `_ghashScratchWipe(wipeLen)` in a `finally` block.
	* @param h0 - BE key word 0.
	* @param h1 - BE key word 1.
	* @param h2 - BE key word 2.
	* @param h3 - BE key word 3.
	* @param totalLen - Expected total bytes to absorb (selects 512B vs 16KB tier).
	* @returns Number of entries per word-striped table to wipe in `_ghashScratchWipe`.
	*/
	function _ghashScratchInit(h0, h1, h2, h3, totalLen) {
		ST[0] = 0;
		ST[1] = 0;
		ST[2] = 0;
		ST[3] = 0;
		const big = totalLen > BIG_THRESHOLD;
		fillTables(W0, W1, W2, W3, big ? 4 : 2, big ? 8 : 4, h0, h1, h2, h3);
		return big ? 1024 : 32;
	}
	/**
	* Resets the scratch accumulator `ST` to zero while keeping the initialized key tables.
	* Used by non-96-bit AES-GCM to reuse the same `H` table across `J0` and tag computation.
	*/
	function _ghashScratchReset() {
		ST[0] = 0;
		ST[1] = 0;
		ST[2] = 0;
		ST[3] = 0;
	}
	/**
	* Absorbs a segment-padded byte array into the shared scratch state.
	* @param wipeLen - Tier marker returned by `_ghashScratchInit` (`32` or `1024`).
	* @param data - Input bytes to absorb.
	* @param rev - `false` for GHASH, `true` for POLYVAL (reverses each 16-byte block).
	*/
	function _ghashScratchUpdate(wipeLen, data, rev) {
		const len = data.length;
		const full = len - len % BLOCK_SIZE$1;
		if (full > 0) {
			if (wipeLen === 1024) qm8ScratchBlocks(data, full, rev);
			else for (let p = 0; p < full; p += BLOCK_SIZE$1) if (!rev) mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(data, p), ST[1] ^ be32(data, p + 4), ST[2] ^ be32(data, p + 8), ST[3] ^ be32(data, p + 12));
			else mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(data, p + 12), ST[1] ^ rbe32(data, p + 8), ST[2] ^ rbe32(data, p + 4), ST[3] ^ rbe32(data, p));
		}
		if (full < len) {
			PAD.fill(0);
			PAD.set(data.subarray(full));
			try {
				if (wipeLen === 1024) qm8ScratchBlocks(PAD, BLOCK_SIZE$1, rev);
				else if (!rev) mulBlock(W0, W1, W2, W3, false, ST[0] ^ be32(PAD, 0), ST[1] ^ be32(PAD, 4), ST[2] ^ be32(PAD, 8), ST[3] ^ be32(PAD, 12));
				else mulBlock(W0, W1, W2, W3, false, ST[0] ^ rbe32(PAD, 12), ST[1] ^ rbe32(PAD, 8), ST[2] ^ rbe32(PAD, 4), ST[3] ^ rbe32(PAD, 0));
			} finally {
				PAD.fill(0);
			}
		}
	}
	/**
	* Absorbs a single 16-byte block passed directly as four big-endian 32-bit words
	* (e.g., GCM / GCM-SIV length blocks) without intermediate buffer allocation.
	*/
	function _ghashScratchWord(wipeLen, w0, w1, w2, w3) {
		mulBlock(W0, W1, W2, W3, wipeLen === 1024, ST[0] ^ w0, ST[1] ^ w1, ST[2] ^ w2, ST[3] ^ w3);
	}
	/**
	* Reads the current scratch accumulator words (in BE order) into a 4-element Int32Array
	* or XORs with an optional BE mask and serializes 16 bytes into `out[off..]`.
	*/
	function _ghashScratchState() {
		return ST;
	}
	/**
	* Serializes `(ST ^ mask)` into `out[off..off+15]`.
	* @param out - Destination buffer.
	* @param off - Byte offset in `out`.
	* @param m0 - BE tag-mask word 0 (`0` for raw GHASH/POLYVAL).
	* @param m1 - BE tag-mask word 1.
	* @param m2 - BE tag-mask word 2.
	* @param m3 - BE tag-mask word 3.
	* @param rev - `true` to byte-reverse the 16-byte output (POLYVAL).
	*/
	function _ghashScratchDigest(out, off, m0, m1, m2, m3, rev) {
		putBE32(out, off, ST[0] ^ m0);
		putBE32(out, off + 4, ST[1] ^ m1);
		putBE32(out, off + 8, ST[2] ^ m2);
		putBE32(out, off + 12, ST[3] ^ m3);
		if (rev) out.subarray(off, off + BLOCK_SIZE$1).reverse();
	}
	/**
	* Wipes the shared scratch accumulator, padding buffer, and initialized table prefix.
	* @param wipeLen - Number of entries returned by `_ghashScratchInit`.
	*/
	function _ghashScratchWipe(wipeLen) {
		ST.fill(0);
		PAD.fill(0);
		W0.fill(0, 0, wipeLen);
		W1.fill(0, 0, wipeLen);
		W2.fill(0, 0, wipeLen);
		W3.fill(0, 0, wipeLen);
	}
	// node_modules/@noble/ciphers/aes.js
	/**
	* {@link https://en.wikipedia.org/wiki/Advanced_Encryption_Standard | AES}
	* a.k.a. Advanced Encryption Standard
	* is a variant of Rijndael block cipher, standardized by NIST in 2001.
	* We provide the fastest available pure JS implementation.
	*
	* `cipher = encrypt(block, key)`
	*
	* Data is split into 128-bit blocks.
	* Encrypted in 10/12/14 rounds (128/192/256 bits). In every round:
	* 1. **S-box**, table substitution
	* 2. **Shift rows**, cyclic shift left of all rows of data array
	* 3. **Mix columns**, multiplying every column by fixed polynomial
	* 4. **Add round key**, round_key xor i-th column of array
	*
	* Check out
	* {@link https://csrc.nist.gov/files/pubs/fips/197/final/docs/fips-197.pdf | FIPS-197},
	* {@link https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-38G.pdf | NIST 800-38G},
	* and {@link https://csrc.nist.gov/csrc/media/projects/cryptographic-standards-and-guidelines/documents/aes-development/rijndael-ammended.pdf | original proposal}.
	* @module
	*/
	var BLOCK_SIZE = 16;
	var POLY = 283;
	function validateKeyLength(key) {
		if (![
			16,
			24,
			32
		].includes(key.length)) throw new Error("\"aes key\" expected Uint8Array of length 16/24/32, got length=" + key.length);
	}
	function mul2(n) {
		return n << 1 ^ POLY & -(n >> 7);
	}
	function mul(a, b) {
		let res = 0;
		for (; b > 0; b >>= 1) {
			res ^= a & -(b & 1);
			a = mul2(a);
		}
		return res;
	}
	var sbox = /* @__PURE__ */ (() => {
		const t = /* @__PURE__ */ new Uint8Array(256);
		for (let i = 0, x = 1; i < 256; i++, x ^= mul2(x)) t[i] = x;
		const box = /* @__PURE__ */ new Uint8Array(256);
		box[0] = 99;
		for (let i = 0; i < 255; i++) {
			let x = t[255 - i];
			x |= x << 8;
			box[t[i]] = (x ^ x >> 4 ^ x >> 5 ^ x >> 6 ^ x >> 7 ^ 99) & 255;
		}
		clean$1(t);
		return box;
	})();
	var rotr32_8 = (n) => n << 24 | n >>> 8;
	var rotl32_8 = (n) => n << 8 | n >>> 24;
	var genEncT = (shift) => {
		const t = /* @__PURE__ */ new Int32Array(256);
		for (let i = 0; i < 256; i++) {
			const s = sbox[i];
			let v = mul(s, 3) << 24 | s << 16 | s << 8 | mul(s, 2);
			for (let k = 0; k < shift; k++) v = rotl32_8(v);
			t[i] = v;
		}
		return t;
	};
	var TE0 = /* @__PURE__ */ genEncT(0);
	var TE1 = /* @__PURE__ */ genEncT(1);
	var TE2 = /* @__PURE__ */ genEncT(2);
	var TE3 = /* @__PURE__ */ genEncT(3);
	var xPowers = /* @__PURE__ */ (() => {
		const p = /* @__PURE__ */ new Uint8Array(16);
		for (let i = 0, x = 1; i < 16; i++, x = mul2(x)) p[i] = x;
		return p;
	})();
	var XK = /* @__PURE__ */ new Int32Array(60);
	var BLK = /* @__PURE__ */ new Int32Array(4);
	var IO_CHUNK = /* @__PURE__ */ new Int32Array(1024);
	var CTR_TAIL = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE);
	var AEAD_TAG = /* @__PURE__ */ new Uint8Array(BLOCK_SIZE);
	var le32 = (b, i) => b[i] | b[i + 1] << 8 | b[i + 2] << 16 | b[i + 3] << 24;
	var putLE32 = (o, i, v) => {
		o[i] = v;
		o[i + 1] = v >>> 8;
		o[i + 2] = v >>> 16;
		o[i + 3] = v >>> 24;
	};
	var subWord = (w) => sbox[w & 255] | sbox[w >>> 8 & 255] << 8 | sbox[w >>> 16 & 255] << 16 | sbox[w >>> 24] << 24;
	function expandKeyInto(key, out) {
		abytes$1(key, void 0, "aes key");
		validateKeyLength(key);
		const len = key.length;
		const nk = len >>> 2;
		const totalWords = len + 28;
		for (let i = 0, p = 0; i < nk; i++, p += 4) out[i] = le32(key, p);
		for (let i = nk; i < totalWords; i++) {
			let t = out[i - 1];
			if (i % nk === 0) t = subWord(rotr32_8(t)) ^ xPowers[i / nk - 1];
			else if (nk > 6 && (i & 7) === 4) t = subWord(t);
			out[i] = out[i - nk] ^ t;
		}
		return totalWords;
	}
	function aesEncBlockXK(s0, s1, s2, s3, totalWords) {
		const rkEnd = totalWords - 4;
		s0 ^= XK[0];
		s1 ^= XK[1];
		s2 ^= XK[2];
		s3 ^= XK[3];
		let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
		for (let k = 4; k < rkEnd - 4; k += 8) {
			t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[k];
			t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[k + 1];
			t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[k + 2];
			t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[k + 3];
			s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ XK[k + 4];
			s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ XK[k + 5];
			s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ XK[k + 6];
			s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ XK[k + 7];
		}
		t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ XK[rkEnd - 4];
		t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ XK[rkEnd - 3];
		t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ XK[rkEnd - 2];
		t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ XK[rkEnd - 1];
		BLK[0] = (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ XK[rkEnd];
		BLK[1] = (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ XK[rkEnd + 1];
		BLK[2] = (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ XK[rkEnd + 2];
		BLK[3] = (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ XK[rkEnd + 3];
	}
	function ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o) {
		const m0 = XK[o], m1 = XK[o + 1], m2 = XK[o + 2], m3 = XK[o + 3];
		const m4 = XK[o + 4], m5 = XK[o + 5], m6 = XK[o + 6], m7 = XK[o + 7];
		const m8 = XK[o + 8], m9 = XK[o + 9], m10 = XK[o + 10], m11 = XK[o + 11];
		const m12 = XK[o + 12], m13 = XK[o + 13], m14 = XK[o + 14], m15 = XK[o + 15];
		const m16 = XK[o + 16], m17 = XK[o + 17], m18 = XK[o + 18], m19 = XK[o + 19];
		const m20 = XK[o + 20], m21 = XK[o + 21], m22 = XK[o + 22], m23 = XK[o + 23];
		const m24 = XK[o + 24], m25 = XK[o + 25], m26 = XK[o + 26], m27 = XK[o + 27];
		const m28 = XK[o + 28], m29 = XK[o + 29], m30 = XK[o + 30], m31 = XK[o + 31];
		const k12 = XK[12], k13 = XK[13], k14 = XK[14], k15 = XK[15];
		const k16 = XK[16], k17 = XK[17], k18 = XK[18], k19 = XK[19];
		const k20 = XK[20], k21 = XK[21], k22 = XK[22], k23 = XK[23];
		const k24 = XK[24], k25 = XK[25], k26 = XK[26], k27 = XK[27];
		for (; p < end; p += 4, lo++) {
			const rt0 = r1_t0_base ^ (isCtrLE ? TE0[lo ^ kb] : TE3[lo ^ kb]);
			let s0 = u0_base ^ TE0[rt0 & 255];
			let s1 = u1_base ^ TE3[rt0 >>> 24];
			let s2 = u2_base ^ TE2[rt0 >>> 16 & 255];
			let s3 = u3_base ^ TE1[rt0 >>> 8 & 255];
			let t0 = 0, t1 = 0, t2 = 0, t3 = 0;
			if (o > 12) {
				t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k12;
				t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k13;
				t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k14;
				t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k15;
				s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k16;
				s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k17;
				s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k18;
				s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k19;
				if (o > 20) {
					t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ k20;
					t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ k21;
					t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ k22;
					t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ k23;
					s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ k24;
					s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ k25;
					s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ k26;
					s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ k27;
				}
			}
			t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m0;
			t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m1;
			t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m2;
			t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m3;
			s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m4;
			s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m5;
			s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m6;
			s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m7;
			t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m8;
			t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m9;
			t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m10;
			t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m11;
			s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m12;
			s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m13;
			s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m14;
			s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m15;
			t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m16;
			t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m17;
			t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m18;
			t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m19;
			s0 = TE0[t0 & 255] ^ TE1[t1 >>> 8 & 255] ^ TE2[t2 >>> 16 & 255] ^ TE3[t3 >>> 24] ^ m20;
			s1 = TE0[t1 & 255] ^ TE1[t2 >>> 8 & 255] ^ TE2[t3 >>> 16 & 255] ^ TE3[t0 >>> 24] ^ m21;
			s2 = TE0[t2 & 255] ^ TE1[t3 >>> 8 & 255] ^ TE2[t0 >>> 16 & 255] ^ TE3[t1 >>> 24] ^ m22;
			s3 = TE0[t3 & 255] ^ TE1[t0 >>> 8 & 255] ^ TE2[t1 >>> 16 & 255] ^ TE3[t2 >>> 24] ^ m23;
			t0 = TE0[s0 & 255] ^ TE1[s1 >>> 8 & 255] ^ TE2[s2 >>> 16 & 255] ^ TE3[s3 >>> 24] ^ m24;
			t1 = TE0[s1 & 255] ^ TE1[s2 >>> 8 & 255] ^ TE2[s3 >>> 16 & 255] ^ TE3[s0 >>> 24] ^ m25;
			t2 = TE0[s2 & 255] ^ TE1[s3 >>> 8 & 255] ^ TE2[s0 >>> 16 & 255] ^ TE3[s1 >>> 24] ^ m26;
			t3 = TE0[s3 & 255] ^ TE1[s0 >>> 8 & 255] ^ TE2[s1 >>> 16 & 255] ^ TE3[s2 >>> 24] ^ m27;
			dst32[p] = src32[p] ^ (sbox[t0 & 255] | sbox[t1 >>> 8 & 255] << 8 | sbox[t2 >>> 16 & 255] << 16 | sbox[t3 >>> 24] << 24) ^ m28;
			dst32[p + 1] = src32[p + 1] ^ (sbox[t1 & 255] | sbox[t2 >>> 8 & 255] << 8 | sbox[t3 >>> 16 & 255] << 16 | sbox[t0 >>> 24] << 24) ^ m29;
			dst32[p + 2] = src32[p + 2] ^ (sbox[t2 & 255] | sbox[t3 >>> 8 & 255] << 8 | sbox[t0 >>> 16 & 255] << 16 | sbox[t1 >>> 24] << 24) ^ m30;
			dst32[p + 3] = src32[p + 3] ^ (sbox[t3 & 255] | sbox[t0 >>> 8 & 255] << 8 | sbox[t1 >>> 16 & 255] << 16 | sbox[t2 >>> 24] << 24) ^ m31;
		}
	}
	function ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src32, dst32, n32) {
		let ctrNum = (isCtrLE ? c0 : byteSwap(c3)) >>> 0;
		if (n32 <= 8) {
			for (let p = 0; p < n32; p += 4) {
				if (isCtrLE) c0 = ctrNum;
				else c3 = byteSwap(ctrNum);
				aesEncBlockXK(c0, c1, c2, c3, totalWords);
				dst32[p] = src32[p] ^ BLK[0];
				dst32[p + 1] = src32[p + 1] ^ BLK[1];
				dst32[p + 2] = src32[p + 2] ^ BLK[2];
				dst32[p + 3] = src32[p + 3] ^ BLK[3];
				ctrNum = ctrNum + 1 >>> 0;
				if (!isCtr32 && !isCtrLE && ctrNum === 0) {
					const w2 = byteSwap(c2) + 1 >>> 0;
					c2 = byteSwap(w2);
					if (w2 === 0) {
						const w1 = byteSwap(c1) + 1 >>> 0;
						c1 = byteSwap(w1);
						if (w1 === 0) c0 = byteSwap(byteSwap(c0) + 1 >>> 0);
					}
				}
			}
			if (isCtrLE) c0 = ctrNum;
			else c3 = byteSwap(ctrNum);
			BLK[0] = c0;
			BLK[1] = c1;
			BLK[2] = c2;
			BLK[3] = c3;
			return;
		}
		const k0 = XK[0], k1 = XK[1], k2 = XK[2], k3 = XK[3];
		const k4 = XK[4], k5 = XK[5], k6 = XK[6], k7 = XK[7];
		const k8 = XK[8], k9 = XK[9], k10 = XK[10], k11 = XK[11];
		const o = totalWords - 32;
		const kb = isCtrLE ? k0 & 255 : k3 >>> 24;
		let r1_t0_base, r1_t1_part, r1_t2_part, r1_t3_part;
		if (isCtrLE) {
			const s1c = c1 ^ k1, s2c = c2 ^ k2, s3c = c3 ^ k3;
			r1_t0_base = TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ TE3[s3c >>> 24] ^ k4;
			r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE2[s3c >>> 16 & 255] ^ k5;
			r1_t2_part = TE0[s2c & 255] ^ TE1[s3c >>> 8 & 255] ^ TE3[s1c >>> 24] ^ k6;
			r1_t3_part = TE0[s3c & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
		} else {
			const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
			r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
			r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
			r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
			r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
		}
		let p = 0;
		while (p < n32) {
			const lo = ctrNum & 255;
			const remWords = 256 - lo << 2;
			const end = p + remWords < n32 ? p + remWords : n32;
			let t1i, t2i, t3i;
			if (isCtrLE) {
				const s0i = ctrNum ^ k0;
				t1i = r1_t1_part ^ TE3[s0i >>> 24];
				t2i = r1_t2_part ^ TE2[s0i >>> 16 & 255];
				t3i = r1_t3_part ^ TE1[s0i >>> 8 & 255];
			} else {
				const s3i = byteSwap(ctrNum) ^ k3;
				t1i = r1_t1_part ^ TE2[s3i >>> 16 & 255];
				t2i = r1_t2_part ^ TE1[s3i >>> 8 & 255];
				t3i = r1_t3_part ^ TE0[s3i & 255];
			}
			const u0_base = TE1[t1i >>> 8 & 255] ^ TE2[t2i >>> 16 & 255] ^ TE3[t3i >>> 24] ^ k8;
			const u1_base = TE0[t1i & 255] ^ TE1[t2i >>> 8 & 255] ^ TE2[t3i >>> 16 & 255] ^ k9;
			const u2_base = TE0[t2i & 255] ^ TE1[t3i >>> 8 & 255] ^ TE3[t1i >>> 24] ^ k10;
			const u3_base = TE0[t3i & 255] ^ TE2[t1i >>> 16 & 255] ^ TE3[t2i >>> 24] ^ k11;
			ctrChunkR12Univ(r1_t0_base, u0_base, u1_base, u2_base, u3_base, lo, kb, isCtrLE, src32, dst32, p, end, o);
			const blocksDone = end - p >>> 2;
			const nextCtr = ctrNum + blocksDone >>> 0;
			if (!isCtr32 && !isCtrLE && nextCtr < ctrNum) {
				const w2 = byteSwap(c2) + 1 >>> 0;
				c2 = byteSwap(w2);
				if (w2 === 0) {
					const w1 = byteSwap(c1) + 1 >>> 0;
					c1 = byteSwap(w1);
					if (w1 === 0) c0 = byteSwap(byteSwap(c0) + 1 >>> 0);
				}
				const s0c = c0 ^ k0, s1c = c1 ^ k1, s2c = c2 ^ k2;
				r1_t0_base = TE0[s0c & 255] ^ TE1[s1c >>> 8 & 255] ^ TE2[s2c >>> 16 & 255] ^ k4;
				r1_t1_part = TE0[s1c & 255] ^ TE1[s2c >>> 8 & 255] ^ TE3[s0c >>> 24] ^ k5;
				r1_t2_part = TE0[s2c & 255] ^ TE2[s0c >>> 16 & 255] ^ TE3[s1c >>> 24] ^ k6;
				r1_t3_part = TE1[s0c >>> 8 & 255] ^ TE2[s1c >>> 16 & 255] ^ TE3[s2c >>> 24] ^ k7;
			}
			ctrNum = nextCtr;
			p = end;
		}
		if (isCtrLE) c0 = ctrNum;
		else c3 = byteSwap(ctrNum);
		BLK[0] = c0;
		BLK[1] = c1;
		BLK[2] = c2;
		BLK[3] = c3;
	}
	var MAX_ALIGNED_CHUNK = 1073741824;
	function ctrCoreXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, src, dst) {
		const len = src.length;
		const full = len - len % BLOCK_SIZE;
		if (full > 0) {
			if (isLE && ((src.byteOffset | dst.byteOffset) & 3) === 0) {
				let off = 0;
				while (off < full) {
					const chunk = full - off > MAX_ALIGNED_CHUNK ? MAX_ALIGNED_CHUNK : full - off;
					const n32 = chunk >>> 2;
					const s32 = new Int32Array(src.buffer, src.byteOffset + off, n32);
					const d32 = new Int32Array(dst.buffer, dst.byteOffset + off, n32);
					ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, s32, d32, n32);
					c0 = BLK[0];
					c1 = BLK[1];
					c2 = BLK[2];
					c3 = BLK[3];
					off += chunk;
				}
			} else try {
				let off = 0;
				while (off < full) {
					const chunk = full - off > 4096 ? 4096 : full - off;
					const n32 = chunk >>> 2;
					for (let i = 0, p = off; i < n32; i++, p += 4) IO_CHUNK[i] = le32(src, p);
					ctrWordsXK(totalWords, isCtrLE, isCtr32, c0, c1, c2, c3, IO_CHUNK, IO_CHUNK, n32);
					c0 = BLK[0];
					c1 = BLK[1];
					c2 = BLK[2];
					c3 = BLK[3];
					for (let i = 0, p = off; i < n32; i++, p += 4) putLE32(dst, p, IO_CHUNK[i]);
					off += chunk;
				}
			} finally {
				IO_CHUNK.fill(0);
			}
		}
		if (full < len) {
			aesEncBlockXK(c0, c1, c2, c3, totalWords);
			try {
				putLE32(CTR_TAIL, 0, BLK[0]);
				putLE32(CTR_TAIL, 4, BLK[1]);
				putLE32(CTR_TAIL, 8, BLK[2]);
				putLE32(CTR_TAIL, 12, BLK[3]);
				for (let i = full, pos = 0; i < len; i++, pos++) dst[i] = src[i] ^ CTR_TAIL[pos];
			} finally {
				CTR_TAIL.fill(0);
			}
		}
		BLK[0] = c0;
		BLK[1] = c1;
		BLK[2] = c2;
		BLK[3] = c3;
	}
	function feedAeadLengths(wipeLen, aadLen, dataLen, rev) {
		const aBits = aadLen * 8;
		const dBits = dataLen * 8;
		const ahi = Math.floor(aBits / 4294967296) | 0;
		const alo = aBits | 0;
		const dhi = Math.floor(dBits / 4294967296) | 0;
		const dlo = dBits | 0;
		if (rev) _ghashScratchWord(wipeLen, dhi, dlo, ahi, alo);
		else _ghashScratchWord(wipeLen, ahi, alo, dhi, dlo);
	}
	/**
	* **GCM** (Galois/Counter Mode): Combines CTR mode with polynomial MAC. Efficient and widely used.
	* Not perfect:
	* a) conservative key wear-out is `2**32` (4B) msgs.
	* b) key wear-out under random nonces is even smaller: `2**23` (8M) messages for `2**-50` chance.
	* c) MAC can be forged: see Poly1305 documentation.
	* @param key - AES key bytes.
	* @param nonce - Nonce bytes (12 recommended, minimum 8; other lengths use GHASH J0 derivation).
	* @param AAD - Additional authenticated data.
	* @returns AEAD cipher instance with a fixed 16-byte tag.
	* @example
	* Encrypts and authenticates plaintext with a fresh key and 12-byte nonce.
	*
	* ```ts
	* import { gcm } from '@noble/ciphers/aes.js';
	* import { randomBytes } from '@noble/ciphers/utils.js';
	* const key = randomBytes(16);
	* const nonce = randomBytes(12);
	* const aad = new TextEncoder().encode('session metadata');
	* const cipher = gcm(key, nonce, aad);
	* cipher.encrypt(new Uint8Array([1, 2, 3]));
	* ```
	*/
	var gcm = /* @__PURE__ */ wrapCipher({
		blockSize: 16,
		nonceLength: 12,
		tagLength: 16,
		withAAD: true,
		varSizeNonce: true
	}, function aesgcm(key, nonce, AAD, ...extra) {
		_checkExtraAAD(extra, true);
		if (nonce.length < 8) throw new Error("aes/gcm: invalid nonce length");
		const tagLength = 16;
		const is96 = nonce.length === 12;
		function initGcm(tw, dataLen) {
			const aadLen = AAD ? AAD.length : 0;
			aesEncBlockXK(0, 0, 0, 0, tw);
			const macLen = is96 ? dataLen + aadLen : dataLen + aadLen + nonce.length;
			const wipeLen = _ghashScratchInit(byteSwap(BLK[0]), byteSwap(BLK[1]), byteSwap(BLK[2]), byteSwap(BLK[3]), macLen);
			let j0;
			let j1;
			let j2;
			let j3;
			if (is96) {
				j0 = le32(nonce, 0);
				j1 = le32(nonce, 4);
				j2 = le32(nonce, 8);
				j3 = 16777216;
			} else {
				_ghashScratchUpdate(wipeLen, nonce, false);
				const nb = nonce.length * 8;
				_ghashScratchWord(wipeLen, 0, 0, Math.floor(nb / 4294967296) | 0, nb | 0);
				const st = _ghashScratchState();
				j0 = byteSwap(st[0]);
				j1 = byteSwap(st[1]);
				j2 = byteSwap(st[2]);
				j3 = byteSwap(st[3]);
				_ghashScratchReset();
			}
			aesEncBlockXK(j0, j1, j2, j3, tw);
			const tm0 = byteSwap(BLK[0]);
			const tm1 = byteSwap(BLK[1]);
			const tm2 = byteSwap(BLK[2]);
			const tm3 = byteSwap(BLK[3]);
			const c3 = byteSwap(byteSwap(j3) + 1 >>> 0);
			return {
				wipeLen,
				aadLen,
				j0,
				j1,
				j2,
				c3,
				tm0,
				tm1,
				tm2,
				tm3
			};
		}
		return {
			encrypt(plaintext) {
				const len = plaintext.length;
				let wipeLen = 0;
				try {
					const tw = expandKeyInto(key, XK);
					const out = new Uint8Array(len + tagLength);
					const g = initGcm(tw, len);
					wipeLen = g.wipeLen;
					const ct = out.subarray(0, len);
					ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, plaintext, ct);
					if (AAD && g.aadLen) _ghashScratchUpdate(wipeLen, AAD, false);
					if (len) _ghashScratchUpdate(wipeLen, ct, false);
					feedAeadLengths(wipeLen, g.aadLen, len, false);
					_ghashScratchDigest(out, len, g.tm0, g.tm1, g.tm2, g.tm3, false);
					return out;
				} finally {
					XK.fill(0);
					BLK.fill(0);
					if (wipeLen) _ghashScratchWipe(wipeLen);
				}
			},
			decrypt(ciphertext) {
				const data = ciphertext.subarray(0, -16);
				const passedTag = ciphertext.subarray(-16);
				const len = data.length;
				let wipeLen = 0;
				try {
					const tw = expandKeyInto(key, XK);
					const g = initGcm(tw, len);
					wipeLen = g.wipeLen;
					if (AAD && g.aadLen) _ghashScratchUpdate(wipeLen, AAD, false);
					if (len) _ghashScratchUpdate(wipeLen, data, false);
					feedAeadLengths(wipeLen, g.aadLen, len, false);
					_ghashScratchDigest(AEAD_TAG, 0, g.tm0, g.tm1, g.tm2, g.tm3, false);
					if (!equalBytes(AEAD_TAG, passedTag)) throw new Error("aes-gcm: invalid tag");
					const out = new Uint8Array(len);
					ctrCoreXK(tw, false, true, g.j0, g.j1, g.j2, g.c3, data, out);
					return out;
				} finally {
					XK.fill(0);
					BLK.fill(0);
					AEAD_TAG.fill(0);
					if (wipeLen) _ghashScratchWipe(wipeLen);
				}
			}
		};
	});
	// node_modules/@noble/hashes/utils.js
	/**
	* Checks if something is Uint8Array. Be careful: nodejs Buffer will return true.
	* @param a - value to test
	* @returns `true` when the value is a Uint8Array-compatible view.
	* @example
	* Check whether a value is a Uint8Array-compatible view.
	* ```ts
	* isBytes(new Uint8Array([1, 2, 3]));
	* ```
	*/
	function isBytes(a) {
		return a instanceof Uint8Array || ArrayBuffer.isView(a) && a.constructor.name === "Uint8Array" && "BYTES_PER_ELEMENT" in a && a.BYTES_PER_ELEMENT === 1;
	}
	var atitle = (title) => title ? `"${title}" ` : "";
	/**
	* Asserts something is a non-negative integer.
	* @param n - number to validate
	* @param title - label included in thrown errors
	* @returns The validated number.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate a non-negative integer option.
	* ```ts
	* anumber(32, 'length');
	* ```
	*/
	function anumber(n, title = "") {
		if (typeof n !== "number") throw new TypeError(atitle(title) + "expected number, got " + typeof n);
		if (!Number.isSafeInteger(n) || n < 0) throw new RangeError(atitle(title) + "expected integer >= 0, got " + n);
		return n;
	}
	/**
	* Validates an output length for APIs that allocate their own output.
	* @param length - Requested number of bytes.
	* @param title - Argument name used in errors.
	* @returns The validated length.
	* @throws If the length is not a number. {@link TypeError}
	* @throws If the length is invalid or reaches 512 MiB. {@link RangeError}
	* @example
	* ```ts
	* import { _checkOutputLength } from '@noble/hashes/utils.js';
	* const out = new Uint8Array(_checkOutputLength(32));
	* ```
	* @internal
	*/
	function _checkOutputLength(length, title = "outputLen") {
		anumber(length, title);
		if (length >= 2 ** 29) throw new RangeError(atitle(title) + "expected fewer than 2^29 bytes");
		return length;
	}
	/**
	* Asserts something is a boolean.
	* @param value - value to validate
	* @param title - label included in thrown errors
	* @returns The validated boolean.
	* @throws On wrong argument types. {@link TypeError}
	* @example
	* Validate a boolean option.
	* ```ts
	* abool(true, 'enableXOF');
	* ```
	*/
	function abool(value, title = "") {
		if (typeof value !== "boolean") throw new TypeError(atitle(title) + "expected boolean, got type=" + typeof value);
		return value;
	}
	/**
	* Asserts something is Uint8Array.
	* @param value - value to validate
	* @param length - optional exact length constraint
	* @param title - label included in thrown errors
	* @returns The validated byte array.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate that a value is a byte array.
	* ```ts
	* abytes(new Uint8Array([1, 2, 3]));
	* ```
	*/
	function abytes(value, length, title = "") {
		if (isBytes(value) && (length === void 0 || value.length === length)) return value;
		if (length !== void 0) anumber(length, "length");
		const bytes = isBytes(value);
		const ofLen = length !== void 0 ? ` of length ${length}` : "";
		const got = bytes ? `length=${value.length}` : `type=${typeof value}`;
		const message = atitle(title) + "expected Uint8Array" + ofLen + ", got " + got;
		if (!bytes) throw new TypeError(message);
		throw new RangeError(message);
	}
	/**
	* Asserts something is a wrapped hash constructor.
	* @param h - hash constructor to validate
	* @throws On wrong argument types or invalid hash wrapper shape. {@link TypeError}
	* @throws On invalid hash metadata ranges or values. {@link RangeError}
	* @throws If the hash metadata allows empty outputs or block sizes. {@link Error}
	* @example
	* Validate a callable hash wrapper.
	* ```ts
	* import { ahash } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* ahash(sha256);
	* ```
	*/
	function ahash(h) {
		if (typeof h !== "function" || typeof h.create !== "function") throw new TypeError("expected hash wrapped by utils.createHasher");
		if (Object.prototype.hasOwnProperty.call(h, "tupleMode") && h.tupleMode) throw new TypeError("expected a byte-stream hash");
		anumber(h.outputLen);
		anumber(h.blockLen);
		if (h.outputLen < 1 || h.blockLen < 1) throw new Error("hash blockLen / outputLen must be >= 1");
	}
	/**
	* Asserts a hash instance has not been destroyed or finished.
	* @param instance - hash instance to validate
	* @param checkFinished - whether to reject finalized instances
	* @throws If `checkFinished` is not a boolean. {@link TypeError}
	* @throws If the hash instance has already been destroyed or finalized. {@link Error}
	* @example
	* Validate that a hash instance is still usable.
	* ```ts
	* import { aexists } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const hash = sha256.create();
	* aexists(hash);
	* ```
	*/
	function aexists(instance, checkFinished = true) {
		if (checkFinished !== true && checkFinished !== false) throw new TypeError("\"checkFinished\" expected boolean, got type=" + typeof checkFinished);
		if (instance.destroyed) throw new Error("hash was destroyed");
		if (checkFinished && instance.finished) throw new Error("digest() was already called");
	}
	/**
	* Asserts output is a sufficiently-sized byte array.
	* @param out - destination buffer
	* @param instance - hash instance providing output length
	* Oversized buffers are allowed; downstream code only promises to fill the first `outputLen` bytes.
	* @throws On wrong argument types. {@link TypeError}
	* @throws On wrong argument ranges or values. {@link RangeError}
	* @example
	* Validate a caller-provided digest buffer.
	* ```ts
	* import { aoutput } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const hash = sha256.create();
	* aoutput(new Uint8Array(hash.outputLen), hash);
	* ```
	*/
	function aoutput(out, instance) {
		abytes(out, void 0, "output");
		const min = instance.outputLen;
		if (!(out.length >= min)) throw new RangeError("\"output\" expected length >= " + min);
	}
	/**
	* Zeroizes typed arrays in place. Warning: JS provides no guarantees.
	* @param arrays - arrays to overwrite with zeros
	* @example
	* Zeroize sensitive buffers in place.
	* ```ts
	* clean(new Uint8Array([1, 2, 3]));
	* ```
	*/
	function clean(...arrays) {
		for (let i = 0; i < arrays.length; i++) arrays[i].fill(0);
	}
	/**
	* Creates a DataView for byte-level manipulation.
	* @param arr - source typed array
	* @returns DataView over the same buffer region.
	* @example
	* Create a DataView over an existing buffer.
	* ```ts
	* createView(new Uint8Array(4));
	* ```
	*/
	function createView(arr) {
		return new DataView(arr.buffer, arr.byteOffset, arr.byteLength);
	}
	/**
	* Absorbs a message and digests it, destroying the owned instance if either step throws.
	* @param hash - Owned hash instance.
	* @param message - Message to absorb.
	* @returns Digest bytes.
	* @example
	* ```ts
	* import { sha256 } from '@noble/hashes/sha2.js';
	* import { _hashOnce } from '@noble/hashes/utils.js';
	* const digest = _hashOnce(sha256.create(), Uint8Array.of(1));
	* ```
	* @internal
	*/
	function _hashOnce(hash, message) {
		try {
			_checkOutputLength(hash.outputLen);
			return hash.update(message).digest();
		} catch (error) {
			hash.destroy();
			throw error;
		}
	}
	/**
	* Allocates and fills an owned digest buffer, wiping it and the hash on failure.
	* @param hash - Hash instance to finalize.
	* @returns Digest bytes.
	* @throws If the digest size has the wrong type. {@link TypeError}
	* @throws If the digest size is out of range. {@link RangeError}
	* @example
	* ```ts
	* import { shake128 } from '@noble/hashes/sha3.js';
	* import { _digestOutput } from '@noble/hashes/utils.js';
	* const digest = _digestOutput(shake128.create().update(Uint8Array.of(1)));
	* ```
	* @internal
	*/
	function _digestOutput(hash) {
		let out;
		try {
			out = new Uint8Array(_checkOutputLength(hash.outputLen));
			hash.digestInto(out);
			return out;
		} catch (error) {
			if (out) clean(out);
			hash.destroy();
			throw error;
		}
	}
	/**
	* Wraps a stateful hash with a bounded direct path for ordinary byte arrays.
	* Algorithm-specific padding, scratch leasing, reentry, and cleanup remain inside `direct`.
	* @param stateful - Existing createHasher-compatible fallback.
	* @param maxLen - Largest input length accepted by the direct path, inclusive.
	* @param direct - Closed short-input implementation.
	* @param onlyDefaultOpts - Whether any supplied options object must use the stateful path.
	* @returns Frozen callable hash with the stateful wrapper's public metadata.
	* @example
	* Wrap a one-block implementation whose padding accepts at most 55 input bytes.
	* ```ts
	* const hash = _wrapShortHash(stateful, 55, direct);
	* ```
	*/
	function _wrapShortHash(stateful, maxLen, direct, onlyDefaultOpts = false) {
		const U8_PROTOTYPE = Uint8Array.prototype;
		const GET_PROTOTYPE = Object.getPrototypeOf;
		const IS_VIEW = ArrayBuffer.isView;
		const HAS_OWN = Object.prototype.hasOwnProperty;
		const GET_TAG = Object.getOwnPropertyDescriptor(GET_PROTOTYPE(U8_PROTOTYPE), Symbol.toStringTag).get;
		const oneShot = (msg, opts) => onlyDefaultOpts && opts !== void 0 || !IS_VIEW(msg) || GET_PROTOTYPE(msg) !== U8_PROTOTYPE || GET_TAG.call(msg) !== "Uint8Array" || HAS_OWN.call(msg, "length") || HAS_OWN.call(msg, "buffer") || HAS_OWN.call(msg, "byteOffset") || HAS_OWN.call(msg, "byteLength") || msg.length > maxLen ? stateful(msg, opts) : direct(msg, msg.length);
		return Object.freeze(Object.assign(oneShot, stateful));
	}
	function _initHasher(hashC, hashCons, info) {
		const tmp = hashCons(void 0);
		hashC.outputLen = tmp.outputLen;
		hashC.blockLen = tmp.blockLen;
		hashC.canXOF = tmp.canXOF;
		hashC.create = (opts) => hashCons(opts);
		if (info) Object.assign(hashC, info);
		return Object.freeze(hashC);
	}
	/**
	* Internal factory for library-owned fixed-output hashes with static metadata and `outputLen`.
	* Avoids pulling `checkOpts` and `_checkOutputLength` into tree-shaken bundles.
	* @param hashCons - hash constructor or factory
	* @param info - library-owned metadata such as DER OID
	* @returns Frozen callable hash wrapper with `.create()`.
	* @example
	* ```ts
	* import { _createHasher } from '@noble/hashes/utils.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* const wrapped = _createHasher(sha256.create);
	* wrapped(new Uint8Array([1]));
	* ```
	* @internal
	*/
	function _createHasher(hashCons, info) {
		const hashC = (msg, opts) => {
			const h = hashCons(opts);
			try {
				return h.update(msg).digest();
			} catch (error) {
				h.destroy();
				throw error;
			}
		};
		return _initHasher(hashC, hashCons, info);
	}
	/**
	* Creates OID metadata for NIST hashes with prefix `06 09 60 86 48 01 65 03 04 02`.
	* @param suffix - final OID byte for the selected hash.
	*   The helper accepts any byte even though only the documented NIST hash
	*   suffixes are meaningful downstream.
	* @returns Object containing the DER-encoded OID.
	* @example
	* Build OID metadata for a NIST hash.
	* ```ts
	* oidNist(0x01);
	* ```
	*/
	var oidNist = (suffix) => ({ oid: Uint8Array.from([
		6,
		9,
		96,
		134,
		72,
		1,
		101,
		3,
		4,
		2,
		suffix
	]) });
	// node_modules/@noble/hashes/hmac.js
	/**
	* HMAC: RFC2104 message authentication code.
	* @module
	*/
	/**
	* Internal class for HMAC.
	* Accepts any byte key, although RFC 2104 §3 recommends keys at least
	* `HashLen` bytes long.
	*/
	var _HMAC = class {
		oHash;
		iHash;
		blockLen;
		outputLen;
		canXOF = false;
		finished = false;
		destroyed = false;
		constructor(hash, key) {
			ahash(hash);
			abytes(key, void 0, "key");
			this.iHash = hash.create();
			if (typeof this.iHash.update !== "function") throw new Error("expected Hash instance");
			this.blockLen = this.iHash.blockLen;
			this.outputLen = this.iHash.outputLen;
			const blockLen = this.blockLen;
			const pad = new Uint8Array(blockLen);
			let hashedKey;
			let oHash;
			try {
				if (key.length > blockLen) {
					const keyHash = hash.create();
					try {
						hashedKey = new Uint8Array(_checkOutputLength(keyHash.outputLen));
						keyHash.update(key).digestInto(hashedKey);
					} finally {
						keyHash.destroy();
					}
				}
				pad.set(hashedKey ?? key);
				for (let i = 0; i < pad.length; i++) pad[i] ^= 54;
				this.iHash.update(pad);
				this.oHash = oHash = hash.create();
				for (let i = 0; i < pad.length; i++) pad[i] ^= 106;
				oHash.update(pad);
			} catch (error) {
				this.iHash.destroy();
				oHash?.destroy();
				throw error;
			} finally {
				clean(pad);
				if (hashedKey) clean(hashedKey);
			}
		}
		update(buf) {
			aexists(this);
			this.iHash.update(buf);
			return this;
		}
		digestInto(out) {
			aexists(this);
			aoutput(out, this);
			this.finished = true;
			const buf = out.subarray(0, this.outputLen);
			this.iHash.digestInto(buf);
			this.oHash.update(buf);
			this.oHash.digestInto(buf);
			this.destroy();
		}
		digest() {
			aexists(this);
			return _digestOutput(this);
		}
		_cloneInto(to) {
			const existing = to;
			to ||= Object.create(Object.getPrototypeOf(this), {});
			const { oHash, iHash, finished, destroyed, blockLen, outputLen, canXOF } = this;
			to = to;
			to.finished = finished;
			to.destroyed = destroyed;
			to.blockLen = blockLen;
			to.outputLen = outputLen;
			to.canXOF = canXOF;
			to.oHash = oHash._cloneInto(existing?.oHash);
			to.iHash = iHash._cloneInto(existing?.iHash);
			return to;
		}
		clone() {
			return this._cloneInto();
		}
		destroy() {
			this.destroyed = true;
			this.oHash.destroy();
			this.iHash.destroy();
		}
	};
	var hmac = /* @__PURE__ */ (() => {
		const hmac_ = ((hash, key, message) => _hashOnce(new _HMAC(hash, key), message));
		hmac_.create = (hash, key) => new _HMAC(hash, key);
		return hmac_;
	})();
	// node_modules/@noble/hashes/hkdf.js
	/**
	* HKDF (RFC 5869): extract + expand in one step.
	* See {@link https://soatok.blog/2021/11/17/understanding-hkdf/}.
	* @module
	*/
	var HKDF_COUNTER = /* @__PURE__ */ Uint8Array.of(0);
	var EMPTY_BUFFER = /* @__PURE__ */ Uint8Array.of();
	/**
	* HKDF-expand from the spec. The most important part. `HKDF-Expand(PRK, info, L) -> OKM`
	* @param hash - hash function that would be used (e.g. sha256)
	* @param prk - a pseudorandom key of at least HashLen octets
	*   (usually, the output from the extract step)
	* @param info - optional context and application specific information (can be a zero-length string)
	* @param length - length of output keying material in bytes.
	*   RFC 5869 §2.3 allows `0..255*HashLen`, so `0` returns an empty OKM.
	* @param _recycled - Internal destroyed extract hashes owned by the combined `hkdf()` call.
	* @returns Output keying material with the requested length.
	* @throws If the requested output length exceeds the HKDF limit
	*   for the selected hash. {@link Error}
	* @example
	* Run the HKDF expand step.
	* ```ts
	* import { expand } from '@noble/hashes/hkdf.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* expand(sha256, new Uint8Array(32), new Uint8Array([1, 2, 3]), 16);
	* ```
	*/
	function expand(hash, prk, info, length = 32, _recycled) {
		ahash(hash);
		anumber(length, "length");
		abytes(prk, void 0, "prk");
		const olen = hash.outputLen;
		if (prk.length < olen) throw new Error("\"prk\" must be at least HashLen octets");
		if (length > 255 * olen) throw new Error("Length must be <= 255*HashLen");
		const blocks = Math.ceil(length / olen);
		if (info === void 0) info = EMPTY_BUFFER;
		else abytes(info, void 0, "info");
		if (!blocks) {
			if (_recycled) clean(prk);
			return /* @__PURE__ */ new Uint8Array();
		}
		const okm = _recycled && blocks === 1 ? prk : new Uint8Array(blocks * olen);
		const { iHash, oHash } = hmac.create(hash, prk);
		const T = _recycled ? prk : new Uint8Array(olen);
		const worker = blocks > 1 ? _recycled?.iHash || hash.create() : void 0;
		for (let counter = 0; counter < blocks - 1; counter++) {
			HKDF_COUNTER[0] = counter + 1;
			const iWork = iHash._cloneInto(worker);
			if (counter) iWork.update(T);
			iWork.update(info).update(HKDF_COUNTER).digestInto(T);
			oHash._cloneInto(worker).update(T).digestInto(T);
			okm.set(T, olen * counter);
		}
		HKDF_COUNTER[0] = blocks;
		if (blocks > 1) iHash.update(T);
		iHash.update(info).update(HKDF_COUNTER).digestInto(T);
		oHash.update(T).digestInto(T);
		okm.set(T, olen * (blocks - 1));
		iHash.destroy();
		oHash.destroy();
		worker?.destroy();
		if (T !== okm) clean(T);
		clean(HKDF_COUNTER);
		if (length === okm.length) return okm;
		const res = okm.slice(0, length);
		clean(okm);
		return res;
	}
	/**
	* HKDF (RFC 5869): derive keys from an initial input.
	* Combines hkdf_extract + hkdf_expand in one step
	* @param hash - hash function that would be used (e.g. sha256)
	* @param ikm - input keying material, the initial key
	* @param salt - optional salt value (a non-secret random value)
	* @param info - optional context and application specific information bytes
	* @param length - length of output keying material in bytes.
	*   RFC 5869 §2.3 allows `0..255*HashLen`, so `0` returns an empty OKM.
	* @returns Output keying material derived from the input key.
	* @throws If the requested output length exceeds the HKDF limit
	*   for the selected hash. {@link Error}
	* @example
	* HKDF (RFC 5869): derive keys from an initial input.
	* ```ts
	* import { hkdf } from '@noble/hashes/hkdf.js';
	* import { sha256 } from '@noble/hashes/sha2.js';
	* import { randomBytes, utf8ToBytes } from '@noble/hashes/utils.js';
	* const inputKey = randomBytes(32);
	* const salt = randomBytes(32);
	* const info = utf8ToBytes('application-key');
	* const okm = hkdf(sha256, inputKey, salt, info, 32);
	* ```
	*/
	var hkdf = (hash, ikm, salt, info, length) => {
		ahash(hash);
		anumber(length, "length");
		if (salt === void 0) salt = new Uint8Array(hash.outputLen);
		const HMAC = hmac.create(hash, salt).update(ikm);
		return expand(hash, HMAC.digest(), info, length, HMAC);
	};
	// node_modules/@noble/hashes/_u64.js
	var fromNumH = (n) => n / 2 ** 32 | 0;
	var fromNumL = (n) => n >>> 0;
	function setU64FromNum(view, byteOffset, n, isLE) {
		const h = fromNumH(n);
		const l = fromNumL(n);
		view.setUint32(byteOffset, isLE ? l : h, isLE);
		view.setUint32(byteOffset + 4, isLE ? h : l, isLE);
	}
	// node_modules/@noble/hashes/_md.js
	/**
	* Internal Merkle-Damgard hash utils.
	* @module
	*/
	/**
	* Merkle-Damgard hash construction base class.
	* Could be used to create MD5, RIPEMD, SHA1, SHA2.
	* Accepts only byte-aligned `Uint8Array` input, even when the underlying spec describes bit
	* strings with partial-byte tails.
	* @param blockLen - internal block size in bytes
	* @param outputLen - digest size in bytes
	* @param padOffset - trailing length field size in bytes
	* @param isLE - whether length and state words are encoded in little-endian
	* @example
	* Use a concrete subclass to get the shared Merkle-Damgard update/digest flow.
	* ```ts
	* import { _SHA1 } from '@noble/hashes/legacy.js';
	* const hash = new _SHA1();
	* hash.update(new Uint8Array([97, 98, 99]));
	* hash.digest();
	* ```
	*/
	var HashMD = class {
		blockLen;
		outputLen;
		canXOF = false;
		padOffset;
		isLE;
		buffer;
		view;
		finished = false;
		length = 0;
		pos = 0;
		destroyed = false;
		constructor(blockLen, outputLen, padOffset, isLE) {
			anumber(blockLen, "blockLen");
			anumber(outputLen, "outputLen");
			anumber(padOffset, "padOffset");
			abool(isLE, "isLE");
			this.blockLen = blockLen;
			this.outputLen = outputLen;
			this.padOffset = padOffset;
			this.isLE = isLE;
			this.buffer = new Uint8Array(blockLen);
			this.view = createView(this.buffer);
		}
		update(data) {
			aexists(this);
			abytes(data);
			const { view, buffer, blockLen } = this;
			const len = data.length;
			let processed = false;
			for (let pos = 0; pos < len;) {
				const take = Math.min(blockLen - this.pos, len - pos);
				if (take === blockLen) {
					if (len - pos < 2 * blockLen && data.byteLength - pos >= blockLen) {
						buffer.set(len === blockLen ? data : data.subarray(pos, pos + blockLen));
						this.process(view, 0);
						buffer.fill(0);
						pos += blockLen;
						processed = true;
						continue;
					}
					const dataView = createView(data);
					for (; blockLen <= len - pos; pos += blockLen) this.process(dataView, pos);
					processed = true;
					continue;
				}
				buffer.set(pos === 0 && take === len ? data : data.subarray(pos, pos + take), this.pos);
				this.pos += take;
				pos += take;
				if (this.pos === blockLen) {
					this.process(view, 0);
					this.pos = 0;
					processed = true;
				}
			}
			this.length += data.length;
			if (processed) this.roundClean();
			return this;
		}
		digestInto(out) {
			aexists(this);
			aoutput(out, this);
			this.finished = true;
			const { buffer, view, blockLen, isLE } = this;
			let { pos } = this;
			buffer[pos++] = 128;
			buffer.fill(0, pos);
			if (this.padOffset > blockLen - pos) {
				this.process(view, 0);
				buffer.fill(0);
			}
			setU64FromNum(view, blockLen - 8, this.length * 8, isLE);
			this.process(view, 0);
			this.roundClean();
			const len = this.outputLen;
			const outLen = len / 4;
			const state = this.get();
			if (len % 4 || outLen > state.length) throw new Error("invalid outputLen");
			for (let i = 0, p = 0; i < outLen; i++, p += 4) {
				const w = state[i];
				if (isLE) {
					out[p] = w;
					out[p + 1] = w >>> 8;
					out[p + 2] = w >>> 16;
					out[p + 3] = w >>> 24;
				} else {
					out[p] = w >>> 24;
					out[p + 1] = w >>> 16;
					out[p + 2] = w >>> 8;
					out[p + 3] = w;
				}
			}
		}
		digest() {
			const { buffer, outputLen } = this;
			this.digestInto(buffer);
			const res = buffer.slice(0, outputLen);
			this.destroy();
			return res;
		}
		_cloneIntoMeta(to) {
			const { buffer, length, finished, destroyed, pos } = this;
			to.destroyed = destroyed;
			to.finished = finished;
			to.length = length;
			to.pos = pos;
			if (pos) to.buffer.set(buffer);
			return to;
		}
		clone() {
			return this._cloneInto();
		}
	};
	/**
	* Initial SHA-2 state: fractional parts of square roots of first 16 primes 2..53.
	* Check out `test/misc/sha2-gen-iv.js` for recomputation guide.
	*/
	/**
	* Derives the first 32 fractional bits of `fn(p)` for the first `out.length` primes `p`, verified
	* against a 32-bit rolling checksum (`31 * h + w`) so a broken root implementation fails fast.
	* @param out - destination typed array to fill
	* @param fn - root function (`Math.sqrt` or `Math.cbrt`)
	* @param check - expected 32-bit signed polynomial checksum over the derived words
	* @returns The filled `out` array.
	* @throws If the derived words fail the integrity checksum. {@link Error}
	* @example
	* ```ts
	* import { _primeRoots } from '@noble/hashes/_md.js';
	* const iv = _primeRoots(new Uint32Array(8), Math.sqrt, -1516613119);
	* ```
	* @internal
	*/
	function _primeRoots(out, fn, check) {
		let h = 0;
		for (let p = 2, i = 0; i < out.length; p++) {
			let d = 2;
			while (p % d) d++;
			if (d === p) {
				const w = fn(p) % 1 * 2 ** 32 | 0;
				out[i++] = w;
				h = (h << 5) - h + w | 0;
			}
		}
		if (h !== check) throw new Error("invalid SHA2 constants");
		return out;
	}
	/** Initial SHA256 state from RFC 6234 §6.1: the first 32 bits of the fractional parts of the
	* square roots of the first eight prime numbers. Exported as a shared table; callers must treat
	* it as read-only because constructors copy words from it by index. */
	var SHA256_IV = /* @__PURE__ */ _primeRoots(/* @__PURE__ */ new Uint32Array(8), Math.sqrt, -1516613119);
	// node_modules/@noble/hashes/sha2.js
	/**
	* SHA2 hash function. A.k.a. sha256, sha384, sha512, sha512_224, sha512_256.
	* SHA256 is the fastest hash implementable in JS, even faster than Blake3.
	* Check out {@link https://www.rfc-editor.org/rfc/rfc4634 | RFC 4634} and
	* {@link https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.180-4.pdf | FIPS 180-4}.
	* @module
	*/
	/**
	* SHA-224 / SHA-256 round constants from RFC 6234 §5.1: the first 32 bits
	* of the cube roots of the first 64 primes (2..311).
	* Derived at import time with a 32-bit integrity checksum (~6,483-ULP margin to nearest boundary).
	*/
	var SHA256_K = /* @__PURE__ */ _primeRoots(/* @__PURE__ */ new Int32Array(64), Math.cbrt, -366505483);
	/**
	* Reusable 16-word rolling SHA-224 / SHA-256 message schedule (off-heap Int32Array avoids
	* V8 on-heap pointer arithmetic and JSC bit-31 deopts). Shared with the short one-shot path.
	*/
	var SHA256_W = /* @__PURE__ */ new Int32Array(/* @__PURE__ */ new ArrayBuffer(64));
	var sha256OneShotBusy = false;
	function setBig32(out, pos, word) {
		out[pos] = word >>> 24;
		out[pos + 1] = word >>> 16;
		out[pos + 2] = word >>> 8;
		out[pos + 3] = word;
	}
	/** Reusable SHA-224 / SHA-256 chaining state for short one-shot calls. */
	var SHA256_S = /* @__PURE__ */ new Int32Array(8);
	function sha256Compress(S, W) {
		let A = S[0], B = S[1], C = S[2], D = S[3], E = S[4], F = S[5], G = S[6], H = S[7];
		let T1 = 0, T2 = 0;
		for (let i = 0; i < 64; i += 2) {
			const j = i & 15;
			let w0 = W[j];
			if (i >= 16) {
				const W15 = W[j + 1 & 15], W2 = W[j + 14 & 15];
				w0 = (w0 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
				W[j] = w0;
			}
			T1 = ((H + SHA256_K[i] | 0) + w0 | 0) + (G ^ E & (F ^ G)) | 0;
			T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
			T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
			H = G;
			G = F;
			F = E;
			E = D + T1 | 0;
			D = C;
			C = B;
			B = A;
			A = T1 + T2 | 0;
			const j1 = i + 1 & 15;
			let w1 = W[j1];
			if (i >= 16) {
				const W15 = W[j1 + 1 & 15], W2 = W[j1 + 14 & 15];
				w1 = (w1 + ((W15 >>> 7 | W15 << 25) ^ (W15 >>> 18 | W15 << 14) ^ W15 >>> 3) | 0) + (W[j1 + 9 & 15] + ((W2 >>> 17 | W2 << 15) ^ (W2 >>> 19 | W2 << 13) ^ W2 >>> 10) | 0) | 0;
				W[j1] = w1;
			}
			T1 = ((H + SHA256_K[i + 1] | 0) + w1 | 0) + (G ^ E & (F ^ G)) | 0;
			T1 = T1 + ((E >>> 6 | E << 26) ^ (E >>> 11 | E << 21) ^ (E >>> 25 | E << 7)) | 0;
			T2 = ((A >>> 2 | A << 30) ^ (A >>> 13 | A << 19) ^ (A >>> 22 | A << 10)) + (A & B ^ C & (A ^ B)) | 0;
			H = G;
			G = F;
			F = E;
			E = D + T1 | 0;
			D = C;
			C = B;
			B = A;
			A = T1 + T2 | 0;
		}
		S[0] = A + S[0] | 0;
		S[1] = B + S[1] | 0;
		S[2] = C + S[2] | 0;
		S[3] = D + S[3] | 0;
		S[4] = E + S[4] | 0;
		S[5] = F + S[5] | 0;
		S[6] = G + S[6] | 0;
		S[7] = H + S[7] | 0;
	}
	function sha256OneShotCore(input, len, IV, outputLen, W, S) {
		S.set(IV);
		for (let start = 0;; start += 64) {
			const blockLen = Math.min(64, Math.max(0, len - start));
			let pos = 0;
			for (; pos + 4 <= blockLen; pos += 4) {
				const offset = start + pos;
				W[pos >>> 2] = input[offset] << 24 | input[offset + 1] << 16 | input[offset + 2] << 8 | input[offset + 3];
			}
			for (let i = pos >>> 2; i < 16; i++) W[i] = 0;
			let word = 0;
			let shift = 24;
			for (; pos < blockLen; pos++, shift -= 8) word |= input[start + pos] << shift;
			if (len >= start && blockLen < 64) W[pos >>> 2] = word | 128 << shift;
			const last = len - start < 56;
			if (last) W[15] = len * 8;
			sha256Compress(S, W);
			if (last) break;
		}
		const out = new Uint8Array(outputLen);
		for (let pos = 0; pos < outputLen; pos += 4) setBig32(out, pos, S[pos >>> 2]);
		return out;
	}
	function sha256HashOneShot(input, len, IV, outputLen) {
		const shared = !sha256OneShotBusy;
		const W = shared ? SHA256_W : /* @__PURE__ */ new Int32Array(16);
		const S = shared ? SHA256_S : /* @__PURE__ */ new Int32Array(8);
		if (shared) sha256OneShotBusy = true;
		try {
			return sha256OneShotCore(input, len, IV, outputLen, W, S);
		} finally {
			for (let i = 0; i < 16; i++) W[i] = 0;
			for (let i = 0; i < 8; i++) S[i] = 0;
			if (shared) sha256OneShotBusy = false;
		}
	}
	function sha256Wrap(stateful, IV) {
		const outputLen = stateful.outputLen;
		return _wrapShortHash(stateful, 119, (input, len) => sha256HashOneShot(input, len, IV, outputLen));
	}
	/** Internal SHA-224 / SHA-256 compression engine from RFC 6234 §6.2. */
	var SHA2_32B = class extends HashMD {
		S;
		constructor(outputLen, IV) {
			super(64, outputLen, 8, false);
			const S = /* @__PURE__ */ new Int32Array(8);
			S.set(IV);
			this.S = S;
		}
		get() {
			return this.S;
		}
		_cloneInto(to) {
			(to ||= new this.constructor()).S.set(this.S);
			return this._cloneIntoMeta(to);
		}
		process(view, offset) {
			for (let i = 0; i < 16; i++, offset += 4) SHA256_W[i] = view.getInt32(offset, false);
			sha256Compress(this.S, SHA256_W);
		}
		roundClean() {
			for (let i = 0; i < 16; i++) SHA256_W[i] = 0;
		}
		destroy() {
			this.destroyed = true;
			this.buffer.fill(0);
			for (let i = 0; i < 8; i++) this.S[i] = 0;
		}
	};
	/** Internal SHA-256 hash class grounded in RFC 6234 §6.2. */
	var _SHA256 = class extends SHA2_32B {
		constructor() {
			super(32, SHA256_IV);
		}
	};
	/**
	* SHA2-256 hash function from RFC 4634. In JS it's the fastest: even faster than Blake3. Some info:
	*
	* - Trying 2^128 hashes would get 50% chance of collision, using birthday attack.
	* - BTC network is doing 2^70 hashes/sec (2^95 hashes/year) as per 2025.
	* - Each sha256 hash is executing 2^18 bit operations.
	* - Good 2024 ASICs can do 200Th/sec with 3500 watts of power, corresponding to 2^36 hashes/joule.
	* @param msg - message bytes to hash
	* @param opts - Reserved hash options.
	* @returns Digest bytes.
	* @example
	* Hash a message with SHA2-256.
	* ```ts
	* sha256(new Uint8Array([97, 98, 99]));
	* ```
	*/
	var sha256 = /* @__PURE__ */ sha256Wrap(/* @__PURE__ */ _createHasher(() => new _SHA256(), /* @__PURE__ */ oidNist(1)), SHA256_IV);
	// node_modules/fflate/esm/browser.js
	var u8 = Uint8Array;
	var u16 = Uint16Array;
	var i32 = Int32Array;
	var fleb = new u8([
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		1,
		1,
		1,
		1,
		2,
		2,
		2,
		2,
		3,
		3,
		3,
		3,
		4,
		4,
		4,
		4,
		5,
		5,
		5,
		5,
		0,
		0,
		0,
		0
	]);
	var fdeb = new u8([
		0,
		0,
		0,
		0,
		1,
		1,
		2,
		2,
		3,
		3,
		4,
		4,
		5,
		5,
		6,
		6,
		7,
		7,
		8,
		8,
		9,
		9,
		10,
		10,
		11,
		11,
		12,
		12,
		13,
		13,
		0,
		0
	]);
	var clim = new u8([
		16,
		17,
		18,
		0,
		8,
		7,
		9,
		6,
		10,
		5,
		11,
		4,
		12,
		3,
		13,
		2,
		14,
		1,
		15
	]);
	var freb = function(eb, start) {
		var b = new u16(31);
		for (var i = 0; i < 31; ++i) b[i] = start += 1 << eb[i - 1];
		var r = new i32(b[30]);
		for (var i = 1; i < 30; ++i) for (var j = b[i]; j < b[i + 1]; ++j) r[j] = j - b[i] << 5 | i;
		return {
			b,
			r
		};
	};
	var _a = freb(fleb, 2);
	var fl = _a.b;
	var revfl = _a.r;
	fl[28] = 258, revfl[258] = 28;
	var _b = freb(fdeb, 0);
	var fd = _b.b;
	_b.r;
	var rev = new u16(32768);
	for (var i = 0; i < 32768; ++i) {
		var x = (i & 43690) >> 1 | (i & 21845) << 1;
		x = (x & 52428) >> 2 | (x & 13107) << 2;
		x = (x & 61680) >> 4 | (x & 3855) << 4;
		rev[i] = ((x & 65280) >> 8 | (x & 255) << 8) >> 1;
	}
	var hMap = (function(cd, mb, r) {
		var s = cd.length;
		var i = 0;
		var l = new u16(mb);
		for (; i < s; ++i) if (cd[i]) ++l[cd[i] - 1];
		var le = new u16(mb);
		for (i = 1; i < mb; ++i) le[i] = le[i - 1] + l[i - 1] << 1;
		var co;
		if (r) {
			co = new u16(1 << mb);
			var rvb = 15 - mb;
			for (i = 0; i < s; ++i) if (cd[i]) {
				var sv = i << 4 | cd[i];
				var r_1 = mb - cd[i];
				var v = le[cd[i] - 1]++ << r_1;
				for (var m = v | (1 << r_1) - 1; v <= m; ++v) co[rev[v] >> rvb] = sv;
			}
		} else {
			co = new u16(s);
			for (i = 0; i < s; ++i) if (cd[i]) co[i] = rev[le[cd[i] - 1]++] >> 15 - cd[i];
		}
		return co;
	});
	var flt = new u8(288);
	for (var i = 0; i < 144; ++i) flt[i] = 8;
	for (var i = 144; i < 256; ++i) flt[i] = 9;
	for (var i = 256; i < 280; ++i) flt[i] = 7;
	for (var i = 280; i < 288; ++i) flt[i] = 8;
	var fdt = new u8(32);
	for (var i = 0; i < 32; ++i) fdt[i] = 5;
	var flrm = /*#__PURE__*/ hMap(flt, 9, 1);
	var fdrm = /*#__PURE__*/ hMap(fdt, 5, 1);
	var max = function(a) {
		var m = a[0];
		for (var i = 1; i < a.length; ++i) if (a[i] > m) m = a[i];
		return m;
	};
	var bits = function(d, p, m) {
		var o = p / 8 | 0;
		return (d[o] | d[o + 1] << 8) >> (p & 7) & m;
	};
	var bits16 = function(d, p) {
		var o = p / 8 | 0;
		return (d[o] | d[o + 1] << 8 | d[o + 2] << 16) >> (p & 7);
	};
	var shft = function(p) {
		return (p + 7) / 8 | 0;
	};
	var slc = function(v, s, e) {
		if (s == null || s < 0) s = 0;
		if (e == null || e > v.length) e = v.length;
		return new u8(v.subarray(s, e));
	};
	var ec = [
		"unexpected EOF",
		"invalid block type",
		"invalid length/literal",
		"invalid distance",
		"stream finished",
		"no stream handler",
		,
		"no callback",
		"invalid UTF-8 data",
		"invalid extra field",
		"date not in range 1980-2099",
		"filename too long",
		"stream finishing",
		"invalid zip data",
		"comment too long"
	];
	var err = function(ind, msg, nt) {
		var e = new Error(msg || ec[ind]);
		e.code = ind;
		if (Error.captureStackTrace) Error.captureStackTrace(e, err);
		if (!nt) throw e;
		return e;
	};
	var inflt = function(dat, st, buf, dict) {
		var sl = dat.length, dl = dict ? dict.length : 0, tbts = sl * 8;
		var noBuf = !buf, fst = st.i;
		var resize = noBuf || fst != 2;
		var final = st.f || 0, pos = st.p || 0, bt = st.b || 0, lm = st.l, dm = st.d, lbt = st.m, dbt = st.n;
		if (!sl || final && !lm) return noBuf ? new u8(0) : buf.subarray(0, st.b || 0);
		if (noBuf) buf = new u8(sl * 3);
		var cbuf = function(l) {
			var bl = buf.length;
			if (l > bl) {
				var nbuf = new u8(Math.max(bl * 2, l));
				nbuf.set(buf);
				buf = nbuf;
			}
		};
		do {
			if (!lm) {
				final = bits(dat, pos, 1);
				var type = bits(dat, pos + 1, 3);
				pos += 3;
				if (!type) {
					var s = shft(pos) + 4, l = dat[s - 4] | dat[s - 3] << 8, t = s + l;
					if (t > sl) {
						if (fst) err(0);
						break;
					}
					if (resize) cbuf(bt + l);
					buf.set(dat.subarray(s, Math.min(t, s + buf.length - bt)), bt);
					st.b = bt += l, st.p = pos = t * 8, st.f = final;
					continue;
				} else if (type == 1) lm = flrm, dm = fdrm, lbt = 9, dbt = 5;
				else if (type == 2) {
					var hLit = bits(dat, pos, 31) + 257, hcLen = bits(dat, pos + 10, 15) + 4;
					var tl = hLit + bits(dat, pos + 5, 31) + 1;
					pos += 14;
					var ldt = new u8(tl);
					var clt = new u8(19);
					for (var i = 0; i < hcLen; ++i) clt[clim[i]] = bits(dat, pos + i * 3, 7);
					pos += hcLen * 3;
					var clb = max(clt), clbmsk = (1 << clb) - 1;
					var clm = hMap(clt, clb, 1);
					for (var i = 0; i < tl;) {
						var r = clm[bits(dat, pos, clbmsk)];
						pos += r & 15;
						var s = r >> 4;
						if (s < 16) ldt[i++] = s;
						else {
							var c = 0, n = 0;
							if (s == 16) n = 3 + bits(dat, pos, 3), pos += 2, c = ldt[i - 1];
							else if (s == 17) n = 3 + bits(dat, pos, 7), pos += 3;
							else if (s == 18) n = 11 + bits(dat, pos, 127), pos += 7;
							while (n--) ldt[i++] = c;
						}
					}
					var lt = ldt.subarray(0, hLit), dt = ldt.subarray(hLit);
					lbt = max(lt);
					dbt = max(dt);
					lm = hMap(lt, lbt, 1);
					dm = hMap(dt, dbt, 1);
				} else err(1);
				if (pos > tbts) {
					if (fst) err(0);
					break;
				}
			}
			if (resize) cbuf(bt + 131072);
			var lms = (1 << lbt) - 1, dms = (1 << dbt) - 1;
			var lpos = pos;
			for (;; lpos = pos) {
				var c = lm[bits16(dat, pos) & lms], sym = c >> 4;
				pos += c & 15;
				if (pos > tbts) {
					if (fst) err(0);
					break;
				}
				if (!c) err(2);
				if (sym < 256) buf[bt++] = sym;
				else if (sym == 256) {
					lpos = pos, lm = null;
					break;
				} else {
					var add = sym - 254;
					if (sym > 264) {
						var i = sym - 257, b = fleb[i];
						add = bits(dat, pos, (1 << b) - 1) + fl[i];
						pos += b;
					}
					var d = dm[bits16(dat, pos) & dms], dsym = d >> 4;
					if (!d) err(3);
					pos += d & 15;
					var dt = fd[dsym];
					if (dsym > 3) {
						var b = fdeb[dsym];
						dt += bits16(dat, pos) & (1 << b) - 1, pos += b;
					}
					if (pos > tbts) {
						if (fst) err(0);
						break;
					}
					if (resize) cbuf(bt + 131072);
					var end = bt + add;
					if (bt < dt) {
						var shift = dl - dt, dend = Math.min(dt, end);
						if (shift + bt < 0) err(3);
						for (; bt < dend; ++bt) buf[bt] = dict[shift + bt];
					}
					for (; bt < end; ++bt) buf[bt] = buf[bt - dt];
				}
			}
			st.l = lm, st.p = lpos, st.b = bt, st.f = final;
			if (lm) final = 1, st.m = lbt, st.d = dm, st.n = dbt;
		} while (!final && (resize || bt < buf.length));
		return bt != buf.length && noBuf ? slc(buf, 0, bt) : buf.subarray(0, bt);
	};
	var et = /*#__PURE__*/ new u8(0);
	var gzs = function(d) {
		if (d[0] != 31 || d[1] != 139 || d[2] != 8) err(6, "invalid gzip data");
		var flg = d[3];
		var st = 10;
		if (flg & 4) st += (d[10] | d[11] << 8) + 2;
		for (var zs = (flg >> 3 & 1) + (flg >> 4 & 1); zs > 0; zs -= !d[st++]);
		return st + (flg & 2);
	};
	var gzl = function(d) {
		var l = d.length;
		return (d[l - 4] | d[l - 3] << 8 | d[l - 2] << 16 | d[l - 1] << 24) >>> 0;
	};
	function gunzipSync(data, opts) {
		var st = gzs(data), sc = data.length - st - 8, su = gzl(data);
		if (sc < 0 || su > sc * 1032) err(6, "invalid gzip data");
		return inflt(data.subarray(st, -8), { i: 2 }, opts && opts.out || new u8(su), opts && opts.dictionary);
	}
	var te = typeof TextEncoder != "undefined" && /*#__PURE__*/ new TextEncoder();
	var td = typeof TextDecoder != "undefined" && /*#__PURE__*/ new TextDecoder();
	try {
		td.decode(et, { stream: true });
	} catch (e) {}
	var dutf8 = function(d) {
		for (var r = "", i = 0;;) {
			var c = d[i++];
			var eb = (c > 127) + (c > 223) + (c > 239);
			if (i + eb > d.length) return {
				s: r,
				r: slc(d, i - 1)
			};
			if (!eb) r += String.fromCharCode(c);
			else if (eb == 3) c = ((c & 15) << 18 | (d[i++] & 63) << 12 | (d[i++] & 63) << 6 | d[i++] & 63) - 65536, r += String.fromCharCode(55296 | c >> 10, 56320 | c & 1023);
			else if (eb & 1) r += String.fromCharCode((c & 31) << 6 | d[i++] & 63);
			else r += String.fromCharCode((c & 15) << 12 | (d[i++] & 63) << 6 | d[i++] & 63);
		}
	};
	/**
	* Converts a string into a Uint8Array for use with compression/decompression methods
	* @param str The string to encode
	* @param latin1 Whether or not to interpret the data as Latin-1. This should
	*               not need to be true unless decoding a binary string.
	* @returns The string encoded in UTF-8/Latin-1 binary
	*/
	function strToU8(str, latin1) {
		if (latin1) {
			var ar_1 = new u8(str.length);
			for (var i = 0; i < str.length; ++i) ar_1[i] = str.charCodeAt(i);
			return ar_1;
		}
		if (te) return te.encode(str);
		var l = str.length;
		var ar = new u8(str.length + (str.length >> 1));
		var ai = 0;
		var w = function(v) {
			ar[ai++] = v;
		};
		for (var i = 0; i < l; ++i) {
			if (ai + 5 > ar.length) {
				var n = new u8(ai + 8 + (l - i << 1));
				n.set(ar);
				ar = n;
			}
			var c = str.charCodeAt(i);
			if (c < 128 || latin1) w(c);
			else if (c < 2048) w(192 | c >> 6), w(128 | c & 63);
			else if (c > 55295 && c < 57344) c = 65536 + ((c & 1023) << 10) | str.charCodeAt(++i) & 1023, w(240 | c >> 18), w(128 | c >> 12 & 63), w(128 | c >> 6 & 63), w(128 | c & 63);
			else w(224 | c >> 12), w(128 | c >> 6 & 63), w(128 | c & 63);
		}
		return slc(ar, 0, ai);
	}
	/**
	* Converts a Uint8Array to a string
	* @param dat The data to decode to string
	* @param latin1 Whether or not to interpret the data as Latin-1. This should
	*               not need to be true unless encoding to binary string.
	* @returns The original UTF-8/Latin-1 string
	*/
	function strFromU8(dat, latin1) {
		if (latin1) {
			var r = "";
			for (var i = 0; i < dat.length; i += 16384) r += String.fromCharCode.apply(null, dat.subarray(i, i + 16384));
			return r;
		} else if (td) return td.decode(dat);
		else {
			var _a = dutf8(dat), s = _a.s, r = _a.r;
			if (r.length) err(8);
			return s;
		}
	}
	// \0vuoto
	var any = new Proxy(function() {}, {
		get: () => any,
		apply: () => any
	});
	var Dexie = class {
		version() {
			return any;
		}
		table() {
			return any;
		}
	};
	// src/lib/db.ts
	var GruzzoloDB = class extends Dexie {
		accounts;
		transactions;
		categories;
		budgets;
		recurring;
		holdings;
		debts;
		valuations;
		trades;
		memories;
		decisions;
		chat;
		settings;
		tombstones;
		local;
		groups;
		groupRecords;
		groupFiles;
		constructor() {
			super("gruzzolo");
			this.version(1).stores({
				accounts: "id, kind, order",
				transactions: "id, date, kind, accountId, toAccountId, holdingId, categoryId, recurringId",
				categories: "id, group, order",
				budgets: "categoryId",
				recurring: "id, nextDate",
				holdings: "id, kind",
				valuations: "id, holdingId, date",
				memories: "id, createdAt",
				decisions: "id, createdAt",
				chat: "id, createdAt",
				settings: "key"
			});
			this.version(2).stores({
				holdings: "id, kind, symbol",
				tombstones: "[table+key], at",
				local: "key"
			});
			this.version(3).stores({
				groups: "id",
				groupRecords: "[groupId+recId], groupId"
			});
			this.version(4).stores({
				debts: "id, kind",
				transactions: "id, date, kind, accountId, toAccountId, holdingId, categoryId, recurringId, debtId"
			});
			this.version(5).stores({ groupFiles: "[groupId+id], groupId" });
			this.version(6).stores({ trades: "id, holdingId, date" });
		}
	};
	new GruzzoloDB();
	var defaultProfile = {
		name: "",
		incomeType: "fisso",
		declaredIncome: 0,
		declaredExpenses: 0,
		dependents: 0,
		goals: "",
		notes: ""
	};
	var defaultSettings = {
		onboarded: false,
		profile: defaultProfile,
		method: "nessuno",
		ai: null,
		lockCredential: null,
		lastBackup: null,
		homeWidgets: null,
		heroButtons: null,
		monthReview: null,
		monthlyBudget: null,
		budgetMode: null,
		payFirstPct: 20,
		payment: null,
		groupPhoto: null,
		monthPlans: {},
		investTargets: {
			tipo: {},
			titolo: {}
		}
	};
	// src/lib/labels.ts
	var accountKinds = {
		conto: {
			label: "Conto corrente",
			emoji: "🏦",
			liquid: true
		},
		carta: {
			label: "Carta prepagata",
			emoji: "💳",
			liquid: true
		},
		contanti: {
			label: "Contanti",
			emoji: "💶",
			liquid: true
		},
		risparmio: {
			label: "Conto deposito / risparmio",
			emoji: "🔒",
			liquid: false
		},
		salvadanaio: {
			label: "Salvadanaio",
			emoji: "🐷",
			liquid: false
		},
		gruppo: {
			label: "Spese condivise",
			emoji: "👥",
			liquid: false
		}
	};
	Object.keys(accountKinds).filter((k) => k !== "gruppo");
	/** la regola di ogni frequenza: ogni n unità */
	function frequencyStep(r) {
		switch (r.frequency) {
			case "giornaliera": return {
				n: 1,
				unit: "giorni"
			};
			case "settimanale": return {
				n: 1,
				unit: "settimane"
			};
			case "bisettimanale": return {
				n: 2,
				unit: "settimane"
			};
			case "mensile": return {
				n: 1,
				unit: "mesi"
			};
			case "bimestrale": return {
				n: 2,
				unit: "mesi"
			};
			case "trimestrale": return {
				n: 3,
				unit: "mesi"
			};
			case "semestrale": return {
				n: 6,
				unit: "mesi"
			};
			case "annuale": return {
				n: 1,
				unit: "anni"
			};
			default: return {
				n: Math.min(999, Math.max(1, Math.round(r.every ?? 1))),
				unit: r.unit ?? "mesi"
			};
		}
	}
	// src/lib/money.ts
	var always = { useGrouping: "always" };
	var euro = new Intl.NumberFormat("it-IT", {
		style: "currency",
		currency: "EUR",
		...always
	});
	var euroRound = new Intl.NumberFormat("it-IT", {
		style: "currency",
		currency: "EUR",
		maximumFractionDigits: 0,
		...always
	});
	new Intl.NumberFormat("it-IT", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
		...always
	});
	/** 123456 → "1.234,56 €" */
	function eur(cents, opts = {}) {
		const value = cents / 100;
		const text = (!opts.exact && (opts.round || Math.abs(value) >= 1e4) ? euroRound : euro).format(Math.abs(value));
		if (value < 0) return `−${text}`;
		if (opts.sign && value > 0) return `+${text}`;
		return text;
	}
	// src/lib/ops.ts
	function nextOccurrence(r, day) {
		const { n, unit } = frequencyStep(r);
		if (unit === "giorni") return addDays(day, n);
		if (unit === "settimane") return addDays(day, 7 * n);
		const next = addMonths(day, unit === "anni" ? 12 * n : n);
		if (!r.anchorDay) return next;
		const month = next.slice(0, 7);
		return `${month}-${String(Math.min(r.anchorDay, daysInMonth(month))).padStart(2, "0")}`;
	}
	// src/lib/finance.ts
	/**
	* l'ordine dei movimenti in tutta l'app: prima i giorni più recenti e, nello stesso giorno, prima quello scritto per
	* ultimo. Prima contava solo il giorno, e a parità di giorno decideva l'id (casuale): l'ultima spesa finiva in fondo
	*/
	var newestFirst = (a, b) => b.date.localeCompare(a.date) || (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
	function balances(d) {
		const map = /* @__PURE__ */ new Map();
		for (const a of d.accounts) map.set(a.id, a.initialBalance);
		const add = (id, v) => {
			if (id && map.has(id)) map.set(id, map.get(id) + v);
		};
		for (const t of d.transactions) if (t.kind === "uscita" || t.kind === "investimento") add(t.accountId, -t.amount);
		else if (t.kind === "entrata" || t.kind === "disinvestimento") add(t.accountId, t.amount);
		else if (t.kind === "trasferimento") {
			add(t.accountId, -t.amount);
			add(t.toAccountId, t.amount);
		}
		return map;
	}
	var isLiquid = (a) => accountKinds[a.kind].liquid;
	function activeAccounts(d) {
		return d.accounts.filter((a) => !a.archived);
	}
	function pots(d) {
		return activeAccounts(d).filter((a) => a.kind === "salvadanaio");
	}
	function monthTotals(d, month) {
		const out = {
			month,
			income: 0,
			expense: 0,
			byCategory: /* @__PURE__ */ new Map(),
			count: 0
		};
		for (const t of d.transactions) {
			if (monthOf(t.date) !== month) continue;
			out.count++;
			if (t.kind === "uscita") {
				out.expense += t.amount;
				const key = t.categoryId ?? "";
				out.byCategory.set(key, (out.byCategory.get(key) ?? 0) + t.amount);
			} else if (t.kind === "entrata") out.income += t.amount;
		}
		return out;
	}
	/** quanto vale al mese un movimento che si ripete (es. 120 € ogni 3 mesi = 40 € al mese) */
	function monthlyEquivalent(r) {
		const { n, unit } = frequencyStep(r);
		const perMonth = unit === "giorni" ? 30.44 / n : unit === "settimane" ? 52 / 12 / n : unit === "mesi" ? 1 / n : 1 / (12 * n);
		return Math.round(r.amount * perMonth);
	}
	/** entrate e spese "tipiche" di un mese: dallo storico, oppure da quanto dichiarato nel profilo */
	function typical(d) {
		const now = monthOf(today());
		const past = [
			1,
			2,
			3
		].map((i) => monthTotals(d, shiftMonth(now, -i))).filter((m) => m.count > 0);
		const active = d.recurring.filter((r) => r.active);
		const fixed = active.filter((r) => r.kind === "uscita").reduce((s, r) => s + monthlyEquivalent(r), 0);
		const recurringIncome = active.filter((r) => r.kind === "entrata").reduce((s, r) => s + monthlyEquivalent(r), 0);
		const { declaredIncome, declaredExpenses } = d.settings.profile;
		const avg = (key) => past.reduce((s, m) => s + m[key], 0) / Math.max(1, past.length);
		const fallbackIncome = declaredIncome || recurringIncome;
		const fallbackExpense = declaredExpenses || fixed;
		let income;
		let expense;
		let source;
		if (past.length >= 2) {
			const paidMonths = d.settings.profile.incomeType === "variabile" ? past : past.filter((m) => m.income > 0);
			const spentMonths = past.filter((m) => m.expense > 0);
			const known = paidMonths.reduce((s, m) => s + m.income, 0);
			income = known > 0 ? known / paidMonths.length : fallbackIncome;
			expense = spentMonths.length ? spentMonths.reduce((s, m) => s + m.expense, 0) / spentMonths.length : fallbackExpense;
			source = "storico";
		} else if (past.length === 1) {
			income = fallbackIncome ? (avg("income") + fallbackIncome) / 2 : avg("income");
			expense = fallbackExpense ? (avg("expense") + fallbackExpense) / 2 : avg("expense");
			source = "misto";
		} else {
			income = fallbackIncome;
			expense = fallbackExpense;
			const cur = monthTotals(d, now);
			const day = Number(today().slice(8));
			if (!expense && cur.expense && day >= 7) expense = cur.expense * daysInMonth(now) / day;
			if (!income && cur.income) income = cur.income;
			source = "dichiarato";
		}
		income = Math.round(income);
		expense = Math.round(Math.max(expense, fixed));
		return {
			income,
			expense,
			fixed,
			variable: Math.max(0, expense - fixed),
			surplus: income - expense,
			source,
			monthsOfData: past.length
		};
	}
	/** tutte le volte che i movimenti ricorrenti scatteranno tra from e to (compresi) */
	function occurrences(d, from, to) {
		const out = [];
		for (const r of d.recurring) {
			if (!r.active) continue;
			let day = r.nextDate;
			for (let i = 0; day <= to && i < 500; i++) {
				if (r.endDate && day > r.endDate) break;
				if (day >= from) out.push({
					date: day,
					recurring: r
				});
				day = nextOccurrence(r, day);
			}
		}
		return out.sort((a, b) => a.date.localeCompare(b.date));
	}
	/**
	* Da quando l'app è in uso: il primo conto creato (non quelli dei gruppi) o il primo movimento, se è più vecchio
	* (chi segna anche spese passate). Null se non c'è ancora niente.
	*/
	function trackedFrom(d) {
		let first = null;
		for (const a of d.accounts) {
			if (a.kind === "gruppo") continue;
			const day = toDay(new Date(a.createdAt));
			if (!first || day < first) first = day;
		}
		for (const x of d.transactions) if (!first || x.date < first) first = x.date;
		return first;
	}
	/**
	* Il cuore dell'app: un mese visto come entrate contro uscite, senza mai guardare i saldi dei conti.
	* Nel mese in corso conta anche quello che sta per succedere: stipendio e spese fisse già programmati.
	*/
	function monthFlow(d, month) {
		const t = today();
		const m = monthTotals(d, month);
		const typ = typical(d);
		const current = month === monthOf(t);
		const days = daysInMonth(month);
		const day = current ? Number(t.slice(8)) : days;
		const daysLeft = current ? days - day + 1 : 0;
		const byId = new Map(d.accounts.map((a) => [a.id, a]));
		const isGroup = (id) => id ? byId.get(id)?.kind === "gruppo" : false;
		let expectedIncome = 0;
		let expectedOn = null;
		let fixedToCome = 0;
		let savedToCome = 0;
		if (current) {
			const isSaving = (id) => {
				const a = id ? byId.get(id) : void 0;
				return !!a && !isLiquid(a) && a.kind !== "gruppo";
			};
			for (const o of occurrences(d, t, endOfMonth(month))) {
				const r = o.recurring;
				if (r.kind === "entrata") {
					expectedIncome += r.amount;
					expectedOn ??= o.date;
				} else if (r.kind === "uscita") fixedToCome += r.amount;
				else if (r.kind === "investimento") savedToCome += r.amount;
				else if (r.kind === "trasferimento") {
					const to = isSaving(r.toAccountId);
					const from = isSaving(r.accountId);
					if (to && !from) savedToCome += r.amount;
					else if (from && !to) savedToCome -= r.amount;
				}
			}
		}
		const known = m.income + expectedIncome;
		const estimated = current && typ.income > 0 && known < typ.income * .5;
		const income = estimated ? typ.income : known;
		const saved = monthSaved(d, month).saved;
		const spends = d.transactions.filter((x) => x.kind === "uscita" && monthOf(x.date) === month);
		const isFixed = (x) => !!x.recurringId || !!x.debtId;
		const fixedPaid = spends.filter(isFixed).reduce((s, x) => s + x.amount, 0);
		const bigOne = Math.max(5e3, typ.variable * .25);
		const steady = spends.filter((x) => !isFixed(x) && x.amount < bigOne).reduce((s, x) => s + x.amount, 0);
		const usual = typ.variable / days;
		const from = current ? trackedFrom(d) : null;
		const startDay = from && monthOf(from) === month ? Number(from.slice(8)) : 1;
		const tracked = Math.max(1, day - startDay + 1);
		const own = steady / tracked;
		const weight = usual > 0 ? tracked / (days - startDay + 1) : 1;
		const pace = Math.round(own * weight + usual * (1 - weight));
		/** quello che probabilmente è uscito prima del primo giorno segnato: conta nelle previsioni, non nello speso */
		const untracked = Math.round(usual * (startDay - 1));
		let advanced = 0;
		for (const x of d.transactions) {
			if (monthOf(x.date) !== month) continue;
			if (x.kind === "uscita" && isGroup(x.accountId)) advanced -= x.amount;
			else if (x.kind === "trasferimento") advanced += (isGroup(x.toAccountId) ? x.amount : 0) - (isGroup(x.accountId) ? x.amount : 0);
		}
		const left = income - m.expense - saved - advanced;
		const room = left - fixedToCome - savedToCome;
		const restDays = current ? days - day : 0;
		const forecastExpense = m.expense + untracked + fixedToCome + pace * restDays;
		return {
			month,
			current,
			received: m.income,
			expectedIncome,
			income,
			estimated,
			expectedOn,
			expense: m.expense,
			fixedPaid,
			saved,
			advanced,
			left,
			fixedToCome,
			savedToCome,
			room,
			pace,
			startDay,
			untracked,
			forecastExpense,
			forecastLeft: room - untracked - pace * restDays,
			perDay: current ? Math.max(0, Math.round(room / Math.max(1, daysLeft))) : 0,
			share: income > 0 ? m.expense / income : 0,
			day,
			days,
			daysLeft,
			count: m.count,
			byCategory: m.byCategory
		};
	}
	function emergency(d) {
		const bal = balances(d);
		const flagged = activeAccounts(d).filter((a) => a.isEmergency);
		const fund = (flagged.length ? flagged : activeAccounts(d).filter((a) => a.kind === "risparmio")).reduce((s, a) => s + (bal.get(a.id) ?? 0), 0);
		const typ = typical(d);
		const months = typ.expense > 0 ? fund / typ.expense : fund > 0 ? Infinity : 0;
		const chosen = flagged.reduce((s, a) => s + (a.target ?? 0), 0);
		const usualMonths = 6;
		if (chosen > 0) return {
			fund,
			months,
			targetMonths: typ.expense > 0 ? Math.max(1, Math.round(chosen / typ.expense)) : usualMonths,
			target: chosen,
			ok: fund >= chosen,
			flagged: true
		};
		return {
			fund,
			months,
			targetMonths: usualMonths,
			target: typ.expense * usualMonths,
			ok: months >= usualMonths,
			flagged: flagged.length > 0
		};
	}
	function goalStatus(d, pot) {
		const bal = balances(d).get(pot.id) ?? 0;
		const t = today();
		const from = addDays(t, -90);
		let inflow = 0;
		for (const tx of d.transactions) {
			if (tx.date < from) continue;
			if (tx.kind === "trasferimento" && tx.toAccountId === pot.id) inflow += tx.amount;
			if (tx.kind === "trasferimento" && tx.accountId === pot.id) inflow -= tx.amount;
		}
		const planned = d.recurring.filter((r) => r.active && r.kind === "trasferimento" && r.toAccountId === pot.id).reduce((s, r) => s + monthlyEquivalent(r), 0);
		const pace = Math.max(planned, Math.round(inflow / 3));
		const target = pot.target ?? 0;
		const remaining = Math.max(0, target - bal);
		const progress = target > 0 ? Math.min(1, Math.max(0, bal / target)) : 0;
		const monthsLeft = pot.deadline ? Math.max(0, daysBetween(t, pot.deadline) / 30.44) : null;
		const required = monthsLeft !== null && remaining > 0 ? Math.ceil(remaining / Math.max(1, monthsLeft)) : 0;
		return {
			balance: bal,
			target,
			remaining,
			progress,
			monthsLeft,
			required,
			pace,
			eta: remaining === 0 ? 0 : pace > 0 ? remaining / pace : null,
			onTrack: remaining === 0 || (monthsLeft === null ? pace > 0 : pace >= required * .95)
		};
	}
	var near5 = (c) => Math.round(c / 500) * 500;
	var r = (c) => eur(c, { round: true });
	/** entrate su cui costruire il budget: con entrate variabili si sta prudenti (90%) */
	function plannedIncome(d) {
		const typ = typical(d);
		const variable = d.settings.profile.incomeType === "variabile";
		return {
			amount: Math.round(typ.income * (variable ? .9 : 1)),
			variable,
			raw: typ.income,
			source: typ.source
		};
	}
	/**
	* Le spese sotto cui un budget non è più credibile: le fisse non si toccano, le necessità
	* variabili si possono comprimere al massimo del 15%, ai desideri resta almeno metà del solito
	* (un budget che azzera la vita fuori casa non lo segue nessuno).
	*/
	function spendingFloors(d) {
		const avg = categoryAverages(d, 3);
		const fixedMap = fixedByCategory(d);
		const sum = (group, what) => d.categories.filter((c) => c.group === group && !c.archived).reduce((s, c) => {
			const f = fixedMap.get(c.id) ?? 0;
			const usual = Math.max(avg.get(c.id) ?? 0, f);
			return s + (what === "fixed" ? f : usual);
		}, 0);
		const needsFixed = sum("necessita", "fixed");
		const needsVar = Math.max(0, sum("necessita", "usual") - needsFixed);
		const wantsFixed = sum("desideri", "fixed");
		const wantsVar = Math.max(0, sum("desideri", "usual") - wantsFixed);
		const needsFloor = needsFixed + Math.round(needsVar * .85);
		const wantsFloor = wantsFixed + Math.round(wantsVar * .5);
		return {
			needsFixed,
			needsVar,
			wantsFixed,
			wantsVar,
			needsFloor,
			wantsFloor,
			total: needsFloor + wantsFloor
		};
	}
	/**
	* Quanto mettere da parte ogni mese. Il punto di partenza è una percentuale delle ENTRATE
	* (20% di base, o quella del metodo scelto), alzata se manca il fondo emergenza o se ci sono
	* obiettivi con scadenza, e abbassata solo se le spese che non si possono tagliare non lasciano spazio.
	*/
	function savingTarget(d) {
		const income = plannedIncome(d).amount;
		const method = d.settings.method;
		const methodShare = method === "paga-prima-te" ? d.settings.payFirstPct / 100 : .2;
		const goals = pots(d).reduce((s, p) => s + goalStatus(d, p).required, 0);
		const em = emergency(d);
		const gap = Math.max(0, em.target - em.fund);
		const emergencyNeed = gap > 0 ? Math.round(gap / (em.months < 1 ? 12 : 24)) : 0;
		if (income <= 0) return {
			amount: Math.max(goals, emergencyNeed),
			share: 0,
			methodShare,
			emergencyNeed,
			goals,
			limited: false,
			reason: "Non conosco le tue entrate."
		};
		if (method === "50-30-20" || method === "paga-prima-te") {
			const amount = Math.round(income * methodShare);
			const why = [`il ${Math.round(methodShare * 100)}% delle entrate, come dice il metodo`];
			if (emergencyNeed > 0) why.push(`servono ${r(emergencyNeed)} al mese per completare il fondo emergenza: vengono da qui`);
			return {
				amount,
				share: methodShare,
				methodShare,
				emergencyNeed,
				goals,
				limited: false,
				reason: why.join("; ")
			};
		}
		const ideal = Math.min(Math.max(Math.round(income * methodShare), emergencyNeed, goals), Math.round(income * .3));
		const room = Math.max(0, income - spendingFloors(d).total);
		const limited = ideal > room;
		const amount = near5(limited ? room : ideal);
		const why = [];
		if (emergencyNeed > Math.round(income * methodShare)) why.push(`per completare il fondo emergenza (mancano ${r(gap)})`);
		else why.push(`il ${Math.round(methodShare * 100)}% delle entrate`);
		if (goals > 0 && goals >= amount * .5) why.push(`gli obiettivi dei salvadanai chiedono ${r(goals)} al mese`);
		if (limited) why.push("ridotto a quello che resta dopo le spese che non puoi tagliare");
		return {
			amount,
			share: amount / income,
			methodShare,
			emergencyNeed,
			goals,
			limited,
			reason: why.join("; ")
		};
	}
	/**
	* Che budget usare. Chi usa l'app solo per vedere quanto spende sceglie «nessuno». Chi la usava prima che si potesse
	* scegliere (null) tiene quello che aveva: la cifra scritta, altrimenti il budget consigliato.
	*/
	function budgetMode(d) {
		return d.settings.budgetMode ?? ((d.settings.monthlyBudget ?? 0) > 0 ? "scelto" : "consigliato");
	}
	/** il budget scritto a mano, se è quello in uso (0 = nessuno) */
	function chosenBudget(d) {
		return budgetMode(d) === "scelto" ? d.settings.monthlyBudget ?? 0 : 0;
	}
	/**
	* Il tetto di spesa del mese: quello scritto dall'utente o quello consigliato, cioè le entrate meno la quota da mettere
	* da parte. Non sono mai le entrate: i soldi che entrano non sono tutti da spendere (l'utente lo ha detto chiaro: è assurdo).
	* null: nessun budget (scelto così, o consigliato ma senza entrate note).
	*/
	function spendingLimit(d) {
		const mode = budgetMode(d);
		if (mode === "nessuno") return null;
		const chosen = chosenBudget(d);
		if (chosen > 0) return {
			amount: chosen,
			chosen: true
		};
		const envelopes = d.settings.method === "buste" ? d.budgets.reduce((s, b) => s + b.monthly, 0) : 0;
		if (envelopes > 0) return {
			amount: envelopes,
			chosen: true
		};
		if (mode === "scelto") return null;
		const amount = suggestedBudget(d);
		return amount > 0 ? {
			amount,
			chosen: false
		} : null;
	}
	/** quanto è uscito in un mese fino a un certo giorno compreso: per confrontare «a oggi» con il mese prima */
	function spentUntil(d, month, day) {
		const last = `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, "0")}`;
		return d.transactions.reduce((s, t) => t.kind === "uscita" && monthOf(t.date) === month && t.date <= last ? s + t.amount : s, 0);
	}
	/** il budget consigliato: le entrate meno la quota da mettere da parte, e comunque mai tutte le entrate. 0 se non si conoscono */
	function suggestedBudget(d) {
		const income = plannedIncome(d).amount;
		return income > 0 ? Math.max(0, near5(Math.min(income - savingTarget(d).amount, income * .95))) : 0;
	}
	/**
	* Il mese misurato sul budget: è la risposta a «quanto posso ancora spendere». Speso + spese fisse da pagare + quello che
	* resta fa sempre il budget, al centesimo. I soldi messi da parte e quelli anticipati agli amici non sono spese: non c'entrano.
	*/
	function monthSpending(d, month) {
		const flow = monthFlow(d, month);
		const found = spendingLimit(d);
		const limit = found && (flow.current || found.chosen) ? found : null;
		const amount = limit?.amount ?? 0;
		const free = amount - flow.expense - flow.fixedToCome;
		const restDays = flow.current ? flow.days - flow.day : 0;
		return {
			flow,
			limit,
			/** quello che resta del budget, togliendo anche le spese fisse ancora da pagare */
			free,
			/** a questo ritmo: quanto avanza del budget a fine mese (sotto zero: di quanto lo si supera) */
			forecastFree: free - flow.untracked - flow.pace * restDays,
			/** quanto al giorno per restare nel budget */
			perDay: flow.current ? Math.max(0, Math.round((free - flow.untracked) / Math.max(1, flow.daysLeft))) : 0,
			/** quello che entra oltre il budget: è la parte da mettere da parte */
			toSetAside: limit ? Math.max(0, flow.income - amount) : 0
		};
	}
	/** spesa mensile tipica per categoria: media degli ultimi n mesi con movimenti */
	function categoryAverages(d, n = 3) {
		const now = monthOf(today());
		const months = Array.from({ length: n }, (_, i) => monthTotals(d, shiftMonth(now, -(i + 1)))).filter((m) => m.count > 0);
		const out = /* @__PURE__ */ new Map();
		if (!months.length) {
			const cur = monthTotals(d, now);
			const day = Number(today().slice(8));
			if (day >= 7) for (const [id, v] of cur.byCategory) out.set(id, Math.round(v * daysInMonth(now) / day));
			return out;
		}
		for (const m of months) for (const [id, v] of m.byCategory) out.set(id, (out.get(id) ?? 0) + v);
		for (const [id, v] of out) out.set(id, Math.round(v / months.length));
		return out;
	}
	/** spese fisse mensili per categoria, dai movimenti programmati (affitto, abbonamenti...) */
	function fixedByCategory(d) {
		const out = /* @__PURE__ */ new Map();
		for (const r of d.recurring) {
			if (!r.active || r.kind !== "uscita" || !r.categoryId) continue;
			out.set(r.categoryId, (out.get(r.categoryId) ?? 0) + monthlyEquivalent(r));
		}
		return out;
	}
	/**
	* soldi messi da parte nel mese: versamenti verso risparmi e salvadanai + investimenti, meno i prelievi.
	* early = quanto è stato messo via entro 3 giorni dall'entrata principale ("paga prima te stesso")
	*/
	function monthSaved(d, month) {
		const byId = new Map(d.accounts.map((a) => [a.id, a]));
		const isSaving = (id) => {
			const a = id ? byId.get(id) : void 0;
			return !!a && !isLiquid(a) && a.kind !== "gruppo";
		};
		const inMonth = d.transactions.filter((t) => monthOf(t.date) === month);
		const payday = inMonth.filter((t) => t.kind === "entrata").sort((a, b) => b.amount - a.amount)[0]?.date ?? null;
		let saved = 0;
		let early = 0;
		for (const t of inMonth) {
			let v = 0;
			if (t.kind === "investimento") v = t.amount;
			else if (t.kind === "disinvestimento") v = -t.amount;
			else if (t.kind === "trasferimento") {
				const to = isSaving(t.toAccountId);
				const from = isSaving(t.accountId);
				if (to && !from) v = t.amount;
				else if (from && !to) v = -t.amount;
			}
			saved += v;
			if (v > 0 && payday && t.date >= payday && t.date <= addDays(payday, 3)) early += v;
		}
		return {
			saved,
			early,
			payday,
			income: monthTotals(d, month).income
		};
	}
	// src/widget/dati.ts
	var hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
	/** come `deriveKeys` in lib/crypto.ts (una prova controlla che escano uguali) */
	function widgetKeys(code) {
		const raw = codeBytes(code);
		const derive = (info) => hkdf(sha256, raw, strToU8("gruzzolo"), strToU8(info), 32);
		return {
			id: hex(derive("id")),
			auth: hex(derive("auth")),
			key: derive("key")
		};
	}
	var base64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
	function fromBase64(text) {
		const s = text.replace(/=+$/, "");
		const out = new Uint8Array(Math.floor(s.length * 3 / 4));
		let bits = 0;
		let have = 0;
		let n = 0;
		for (let i = 0; i < s.length; i++) {
			bits = (bits << 6 | base64.indexOf(s[i])) & 16777215;
			have += 6;
			if (have >= 8) {
				have -= 8;
				out[n++] = bits >> have & 255;
			}
		}
		return out;
	}
	/** la copia cifrata del server → gli stessi dati che `loadData` legge dal telefono */
	function openVault(key, sealed) {
		const bytes = fromBase64(sealed);
		const plain = gcm(key, bytes.subarray(0, 12)).decrypt(bytes.subarray(12));
		const { tables } = JSON.parse(strFromU8(gunzipSync(plain)));
		const rows = (name) => tables[name] ?? [];
		const byOrder = (a, b) => a.order - b.order;
		const saved = Object.fromEntries(rows("settings").map((r) => [r.key, r.value]));
		return {
			accounts: rows("accounts").sort(byOrder),
			transactions: rows("transactions").sort(newestFirst),
			categories: rows("categories").sort(byOrder),
			budgets: rows("budgets"),
			recurring: rows("recurring"),
			groups: rows("groups"),
			settings: {
				...defaultSettings,
				...saved,
				profile: {
					...defaultProfile,
					...saved.profile
				}
			}
		};
	}
	// src/widget/riassunto.ts
	var exact = (c) => eur(c, { exact: true });
	var round = (c) => eur(c, { round: true });
	/** un titolo lungo schiaccerebbe la cifra accanto */
	var short = (text) => {
		const letters = [...text];
		return letters.length > 22 ? `${letters.slice(0, 21).join("").trimEnd()}…` : text;
	};
	function summary(d) {
		const month = monthOf(today());
		const { flow: f, limit, free, perDay } = monthSpending(d, month);
		const prev = shiftMonth(month, -1);
		const whole = limit ? Math.max(limit.amount, f.expense + f.fixedToCome) : 0;
		const categories = new Map(d.categories.map((c) => [c.id, c]));
		const spent = [...f.byCategory.entries()].filter(([, amount]) => amount > 0).sort((a, b) => b[1] - a[1]);
		const part = (icon, label, amount) => ({
			icon,
			label: short(label),
			share: amount / f.expense,
			percent: `${Math.round(amount / f.expense * 100)}%`
		});
		const parts = limit ? [] : spent.slice(0, 4).map(([id, amount]) => part(categories.get(id)?.emoji ?? "🔹", categories.get(id)?.name ?? "Senza categoria", amount));
		const rest = spent.slice(4).reduce((sum, [, amount]) => sum + amount, 0);
		if (!limit && rest > 0) parts.push(part("+", "Il resto", rest));
		let main = null;
		if (limit) main = {
			label: free < 0 ? "⚠ Oltre il budget" : "Restano",
			value: exact(Math.abs(free))
		};
		else if (monthTotals(d, prev).count > 0) main = {
			label: "Il mese scorso a oggi",
			value: round(spentUntil(d, prev, f.day))
		};
		let pace = null;
		if (limit && free > 0 && perDay > 0) pace = `Per restare nel budget: ${round(perDay)} al giorno`;
		else if (!limit && f.pace > 0) pace = `Circa ${round(f.pace)} al giorno`;
		return {
			when: atMonth(month).split(" ").slice(0, 2).join(" "),
			spent: exact(f.expense),
			reference: limit ? `su ${limit.amount % 100 === 0 ? round(limit.amount) : exact(limit.amount)} di budget${limit.chosen ? "" : " consigliato"}` : null,
			bar: limit ? {
				spent: f.expense / whole,
				fixed: f.fixedToCome / whole
			} : null,
			parts,
			percent: limit ? `${Math.round(f.expense / limit.amount * 100)}%` : null,
			fixed: f.fixedToCome > 0 ? {
				label: "Spese fisse da pagare",
				value: exact(f.fixedToCome)
			} : null,
			main,
			pace,
			recent: d.transactions.filter((t) => monthOf(t.date) === month && t.date <= today() && (t.kind === "uscita" || t.kind === "entrata")).slice(0, 4).map((t) => {
				const c = categories.get(t.categoryId ?? "");
				const income = t.kind === "entrata";
				return {
					icon: c?.emoji ?? (income ? "💶" : "🧾"),
					title: short(t.note || c?.name || (income ? "Entrata" : "Spesa")),
					value: `${income ? "+" : ""}${exact(t.amount)}`,
					income
				};
			})
		};
	}
	// src/widget/widget.ts
	var codeKey = "auragruzzolo-codice";
	/** un problema da dire a parole a chi guarda (a differenza della rete che manca, dove basta l'ultima copia) */
	var Problem = class extends Error {};
	var copyPath = () => FileManager.local().joinPath(FileManager.local().documentsDirectory(), "auragruzzolo-widget.json");
	/** l'ultima copia scaricata: resta cifrata anche qui */
	function lastCopy(id) {
		try {
			const files = FileManager.local();
			if (!files.fileExists(copyPath())) return null;
			const copy = JSON.parse(files.readString(copyPath()));
			return copy.id === id ? copy : null;
		} catch {
			return null;
		}
	}
	async function download({ id, auth }) {
		const request = new Request(`https://gruzzolo.tappa.workers.dev/api/sync/${id}`);
		request.headers = { Authorization: `Bearer ${auth}` };
		request.timeoutInterval = 15;
		const text = await request.loadString();
		const status = request.response.statusCode;
		if (status === 404 || status === 403) throw new Problem("Non trovo dati con questo codice. Controlla in Profilo → Sincronizzazione.");
		if (status !== 200) throw new Error(`Il server ha risposto ${status}`);
		const body = JSON.parse(text);
		return {
			id,
			data: body.data,
			updatedAt: body.updatedAt
		};
	}
	async function load(code) {
		const keys = widgetKeys(code);
		let vault;
		let offline = null;
		try {
			vault = await download(keys);
			try {
				FileManager.local().writeString(copyPath(), JSON.stringify(vault));
			} catch {}
		} catch (e) {
			const copy = e instanceof Problem ? null : lastCopy(keys.id);
			if (!copy) throw e instanceof Problem ? e : new Problem("Senza rete non riesco a leggere i tuoi dati. Riprovo più tardi.");
			vault = copy;
			const day = toDay(new Date(copy.updatedAt));
			offline = `Senza rete, dati ${day === today() ? "di oggi" : `del ${fullDate(day).split(" ").slice(0, 2).join(" ")}`}`;
		}
		return {
			summary: summary(openVault(keys.key, vault.data)),
			offline
		};
	}
	var white = (alpha = 1) => new Color("#ffffff", alpha);
	function write(to, text, size, font = "regularRoundedSystemFont", color = white(.85)) {
		const t = to.addText(text);
		t.font = Font[font](size);
		t.textColor = color;
		t.lineLimit = 1;
		t.minimumScaleFactor = .5;
		return t;
	}
	function surface() {
		const w = new ListWidget();
		const g = new LinearGradient();
		g.colors = [new Color("#1a352b"), new Color("#0e1d17")];
		g.locations = [0, 1];
		g.startPoint = new Point(0, 0);
		g.endPoint = new Point(.6, 1);
		w.backgroundGradient = g;
		w.setPadding(16, 16, 16, 16);
		w.url = `https://gruzzolo.tappa.workers.dev/`;
		return w;
	}
	/** speso, spese fisse ancora da pagare, e il vuoto è quello che resta */
	function addBar(to, bar, width) {
		const spent = bar.spent > 0 ? Math.min(width, Math.max(barHeight, bar.spent * width)) : 0;
		const fixed = bar.fixed > 0 ? Math.max(barHeight, bar.fixed * width - 2) : 0;
		const start = Math.min(spent > 0 ? spent + 2 : 0, width - fixed);
		drawPills(to, width, [
			{
				x: 0,
				w: width,
				color: white(.14)
			},
			...fixed > 0 ? [{
				x: start,
				w: fixed,
				color: orange(.45)
			}] : [],
			...spent > 0 ? [{
				x: 0,
				w: spent,
				color: orange()
			}] : []
		]);
	}
	/** senza budget: la stessa barra, divisa per categorie dalla più grande alla più piccola */
	function addParts(to, parts, width) {
		const gap = 2;
		const room = width - gap * (parts.length - 1);
		const widths = parts.map((p) => Math.max(barHeight, p.share * room));
		widths[0] -= widths.reduce((sum, w) => sum + w, 0) - room;
		let x = 0;
		drawPills(to, width, widths.map((w, i) => {
			const pill = {
				x,
				w,
				color: orange(shades[i])
			};
			x += w + gap;
			return pill;
		}));
	}
	var barHeight = 10;
	/** quanto è piena la tinta di ogni categoria, sul fondo scuro */
	var shades = [
		1,
		.76,
		.56,
		.4,
		.27
	];
	var orange = (alpha = 1) => new Color("#ff7a45", alpha);
	function drawPills(to, width, pills) {
		const height = barHeight;
		const ctx = new DrawContext();
		ctx.size = new Size(width, height);
		ctx.opaque = false;
		ctx.respectScreenScale = true;
		for (const { x, w, color } of pills) {
			const p = new Path();
			p.addRoundedRect(new Rect(x, 0, w, height), height / 2, height / 2);
			ctx.addPath(p);
			ctx.setFillColor(color);
			ctx.fillPath();
		}
		to.addImage(ctx.getImage()).resizable = true;
	}
	function row(to) {
		const s = to.addStack();
		s.centerAlignContent();
		return s;
	}
	/** a cosa corrisponde ogni pezzo della barra, nello stesso ordine */
	function addLegend(to, parts, size, names) {
		const r = row(to);
		parts.forEach((p, i) => {
			if (i > 0 && !names) r.addSpacer();
			const item = row(r);
			item.spacing = 3;
			write(item, p.icon, size);
			if (names) write(item, p.label, size);
			write(item, p.percent, size, "semiboldRoundedSystemFont", white());
			if (!names) return;
			if (i === 0) item.size = new Size(126, 0);
			item.addSpacer();
		});
	}
	function small({ summary: s, offline }) {
		const w = surface();
		if (s.parts.length) w.setPadding(12, 16, 12, 16);
		write(w, `Speso ${s.when}`, 13);
		write(w, s.spent, 28, "heavyRoundedSystemFont", white());
		if (s.bar) {
			w.addSpacer(6);
			addBar(w, s.bar, 126);
		} else if (s.parts.length) {
			w.addSpacer(4);
			addParts(w, s.parts, 126);
			w.addSpacer(3);
			addLegend(w, s.parts.slice(0, 2), 13, false);
		}
		w.addSpacer();
		if (s.main) {
			write(w, s.main.label, 13);
			write(w, s.main.value, s.parts.length ? 17 : 20, "boldRoundedSystemFont", white());
		}
		if (offline) write(w, offline, 11, "regularRoundedSystemFont", white(.7));
		return w;
	}
	function wide({ summary: s, offline }, large) {
		const w = surface();
		if (!large) w.setPadding(12, 16, 12, 16);
		const top = row(w);
		write(top, `Hai speso ${s.when}`, 14);
		top.addSpacer();
		const add = row(top);
		add.backgroundColor = new Color("#3ad6a0");
		add.cornerRadius = 14;
		add.setPadding(6, 12, 6, 12);
		add.url = `https://gruzzolo.tappa.workers.dev/nuovo`;
		write(add, "+ Aggiungi", 13, "boldRoundedSystemFont", new Color("#0e1d17"));
		const amount = w.addStack();
		amount.bottomAlignContent();
		amount.spacing = 8;
		write(amount, s.spent, large && !s.parts.length ? 40 : large ? 34 : 30, "heavyRoundedSystemFont", white());
		const aside = s.reference ?? (offline || (s.parts.length && s.fixed ? `+ ${s.fixed.value} di fisse` : null));
		if (aside && !large) write(amount, aside, 14);
		if (s.reference && large) write(w, s.reference, 15);
		if (s.bar) {
			w.addSpacer(6);
			addBar(w, s.bar, 306);
		} else if (s.parts.length) {
			w.addSpacer(6);
			addParts(w, s.parts, 306);
			w.addSpacer(5);
			if (large) for (let i = 0; i < s.parts.length; i += 2) addLegend(w, s.parts.slice(i, i + 2), 14, true);
			else addLegend(w, s.parts, 13, false);
		}
		w.addSpacer(large ? s.parts.length ? 8 : 12 : void 0);
		const size = large ? 15 : 14;
		for (const line of [large || !(offline || s.parts.length) ? s.fixed : null, s.main]) {
			if (!line) continue;
			const strong = line === s.main;
			const r = row(w);
			write(r, line.label, size, strong ? "semiboldRoundedSystemFont" : void 0, strong ? white() : void 0);
			r.addSpacer();
			write(r, line.value, strong ? size + 4 : size, strong ? "boldRoundedSystemFont" : "semiboldRoundedSystemFont", white());
		}
		if (large) {
			if (s.pace) write(w, s.pace, 14);
			w.addSpacer(s.parts.length ? 8 : 14);
			for (const t of s.recent.slice(0, s.parts.length ? 3 : 4)) {
				const r = row(w);
				r.setPadding(4, 0, 4, 0);
				r.spacing = 8;
				write(r, t.icon, 15);
				write(r, t.title, 15).minimumScaleFactor = 1;
				r.addSpacer();
				write(r, t.value, 15, "semiboldRoundedSystemFont", t.income ? new Color("#7cc4ff") : white());
			}
			w.addSpacer();
		}
		if (offline && (large || s.reference)) write(w, offline, 11, "regularRoundedSystemFont", white(.7));
		return w;
	}
	/** schermata di blocco: solo testo, i colori li decide l'iPhone */
	function accessory(family, { summary: s }) {
		const w = new ListWidget();
		w.url = `https://gruzzolo.tappa.workers.dev/`;
		if (family === "accessoryInline") write(w, s.main && s.bar ? `${s.main.label} ${s.main.value}` : `Spesi ${s.spent}`, 14);
		else if (family === "accessoryCircular") {
			write(w, s.percent ?? s.spent, 18, "boldRoundedSystemFont", white());
			write(w, s.percent ? "budget" : "spesi", 11);
		} else {
			write(w, `Speso ${s.when}`, 13);
			write(w, s.spent, 20, "boldRoundedSystemFont", white());
			if (s.main) write(w, `${s.main.label} ${s.main.value}`, 13);
		}
		return w;
	}
	function message(text, connect) {
		const w = surface();
		write(w, "AuraGruzzolo", 15, "boldRoundedSystemFont", white());
		w.addSpacer(6);
		const t = write(w, text, 13);
		t.lineLimit = 6;
		t.minimumScaleFactor = .8;
		if (connect) w.url = URLScheme.forRunningScript();
		return w;
	}
	var build = (family, r) => family.startsWith("accessory") ? accessory(family, r) : family === "small" ? small(r) : wide(r, family !== "medium");
	var reason = (e) => e instanceof Problem ? e.message : "Qualcosa non ha funzionato: apri AuraGruzzolo e riprova.";
	async function say(title, text) {
		const a = new Alert();
		a.title = title;
		a.message = text;
		a.addCancelAction("Ho capito");
		await a.presentAlert();
	}
	/** chiede il codice finché non è quello giusto; null se si rinuncia */
	async function askCode() {
		let typed = "";
		for (;;) {
			const a = new Alert();
			a.title = "Collega AuraGruzzolo";
			a.message = "Incolla il codice di sincronizzazione: lo trovi nell’app in Profilo → Sincronizzazione. Resta solo su questo iPhone.";
			a.addTextField("XXXX-XXXX-…", typed);
			a.addAction("Collega");
			a.addCancelAction("Annulla");
			if (await a.presentAlert() === -1) return null;
			typed = a.textFieldValue(0);
			const code = normalizeCode(typed);
			if (code.length !== 32) {
				await say("Il codice non è completo", code.length === 24 ? "Questo è il codice di un gruppo: serve quello di sincronizzazione, di 32 caratteri." : `Deve avere 32 caratteri, qui ce ne sono ${code.length}.`);
				continue;
			}
			try {
				const result = await load(code);
				Keychain.set(codeKey, code);
				return result;
			} catch (e) {
				await say("Non riesco a collegarmi", e instanceof Problem ? e.message : "Il codice non sembra quello giusto.");
			}
		}
	}
	async function inApp() {
		let result = null;
		if (Keychain.contains(codeKey)) try {
			result = await load(Keychain.get(codeKey));
		} catch (e) {
			await say("Non riesco a leggere i dati", reason(e));
		}
		else {
			result = await askCode();
			if (!result) return;
		}
		const a = new Alert();
		a.title = "Widget di AuraGruzzolo";
		a.message = result ? "È collegato. Per averlo nella schermata Home aggiungi un widget di Scriptable e scegli questo script." : "";
		const actions = [];
		const add = (title, run) => {
			a.addAction(title);
			actions.push(run);
		};
		if (result) {
			const r = result;
			add("Anteprima piccolo", () => build("small", r).presentSmall());
			add("Anteprima medio", () => build("medium", r).presentMedium());
			add("Anteprima grande", () => build("large", r).presentLarge());
		}
		add("Cambia codice", askCode);
		a.addDestructiveAction("Scollega");
		actions.push(async () => {
			Keychain.remove(codeKey);
			if (FileManager.local().fileExists(copyPath())) FileManager.local().remove(copyPath());
		});
		a.addCancelAction("Chiudi");
		const choice = await a.presentSheet();
		if (choice >= 0) await actions[choice]();
	}
	async function inWidget() {
		let w;
		if (!Keychain.contains(codeKey)) w = message("Toccami per collegare i tuoi dati.", true);
		else try {
			w = build(config.widgetFamily ?? "small", await load(Keychain.get(codeKey)));
		} catch (e) {
			w = message(reason(e), false);
		}
		w.refreshAfterDate = new Date(Date.now() + 12e5);
		Script.setWidget(w);
	}
	async function main() {
		if (config.runsInWidget || config.runsInAccessoryWidget) await inWidget();
		else await inApp();
		Script.complete();
	}
	exports.main = main;
	return exports;
})({});

await AuraGruzzolo.main()
