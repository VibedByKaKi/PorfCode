export const isSea = () => false
export const getRawAsset = () => { throw new Error("no SEA assets") }
export const getAsset = getRawAsset
export const getAssetAsBlob = getRawAsset
export const getAssetKeys = () => []
export const setKeys = () => {}
export default { isSea, getRawAsset, getAsset, getAssetAsBlob, getAssetKeys, setKeys }
