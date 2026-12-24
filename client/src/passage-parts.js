// Keep UTF-16 offsets identical to split('') and the server's scoring indices.
export function splitEnglishPassage(passage) {
  return Array.from(passage.matchAll(/\S+|\s+/g), match => ({
    text: match[0],
    start: match.index,
    isWord: !/\s/.test(match[0][0])
  }));
}
