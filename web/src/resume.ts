import { pdfText } from "./coverage";
export async function resumeText(file: Blob, name: string) {
  if (!file.size || file.size > 3145728) throw Error("Check file size");
  let text = "";
  if (/\.txt$/i.test(name)) text = await file.text();
  else if (/\.docx$/i.test(name)) {
    const { unzipSync, strFromU8 } = await import("fflate");
    let found = false;
    const parts = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (e) => {
        if (e.name !== "word/document.xml") return false;
        if (found || e.originalSize > 3000000) throw Error("Check document");
        found = true;
        return true;
      },
    });
    const xml = strFromU8(parts["word/document.xml"]);
    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error("Unsupported XML");
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw Error("Invalid document");
    text = Array.from(doc.getElementsByTagNameNS("*", "p"), (p) =>
      Array.from(p.getElementsByTagNameNS("*", "t"), (n) => n.textContent).join(
        "",
      ),
    ).join("\n");
  } else return pdfText(file);
  if (!text.trim() || text.length > 60000 || text.includes("\0"))
    throw Error("Check text");
  return text.trim();
}
