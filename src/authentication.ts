import CryptoJS from "crypto-js";

const apiKey =
  "U2FsdGVkX19SbSjwgkLwaetWFu2z3PYNvDnx0GJo6AgFp5MqGpVItPjGmiWw80AEBsCUE4UGLGiRvdkthQzqiQ==";

/**
 * Returns the gemini api key
 */
export function authenticate(key: string) {
  try {
    const bytes = CryptoJS.AES.decrypt(apiKey, key);
    const decryptedString = bytes.toString(CryptoJS.enc.Utf8);
    if (
      decryptedString.charAt(0) != "|" ||
      decryptedString.charAt(decryptedString.length - 1) != "|"
    ) {
      return null;
    }
    return decryptedString.slice(1, decryptedString.length - 1);
  } catch (err) {
    return null;
  }
}

export function encrypt(password: string) {
  const encryptedAuthKey = CryptoJS.AES.encrypt(`|${apiKey}|`, password);
  console.log(`Encrypted auth key: '${encryptedAuthKey}'`);
}
