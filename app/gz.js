// The model, light and floor files are packed once more with gzip; the browser unpacks them outside of the page thread. A file that is not packed is taken as it is.
export const canUnpack=typeof DecompressionStream==='function';
export async function unpack(buf){const h=new Uint8Array(buf,0,Math.min(2,buf.byteLength));if(h[0]!==0x1f||h[1]!==0x8b)return buf;return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()}
