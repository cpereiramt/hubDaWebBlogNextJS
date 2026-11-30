/* global self */
self.onmessage = ({ data }) => {
  try {
    const regex = new RegExp(data.pattern, data.flags)
    const matches = []
    if (regex.global || regex.sticky) {
      let match
      while (matches.length < 100 && (match = regex.exec(data.text))) {
        matches.push({ index: match.index, match: match[0], groups: match.slice(1) })
        if (!match[0].length) {
          const cp = data.text.codePointAt(regex.lastIndex)
          regex.lastIndex += (regex.unicode || regex.unicodeSets) && cp > 65535 ? 2 : 1
        }
      }
    } else {
      const match = regex.exec(data.text)
      if (match) matches.push({ index: match.index, match: match[0], groups: match.slice(1) })
    }
    self.postMessage({ result: JSON.stringify({ matches, limitReached: matches.length === 100 }, null, 2) })
  } catch (error) {
    self.postMessage({ error: error.message })
  }
}
