export function parseClip(text: string) {
  if (text.length > 120000) throw Error();
  const row = JSON.parse(text);
  if (row?.format !== "careeros-job-v1") throw Error();
  function field(name: string, max = 240, required = false) {
    const value = row[name];
    if (
      typeof value !== "string" ||
      value.length > max ||
      (required && !value.trim()) ||
      value.includes("\0")
    )
      throw Error();
    return value.trim();
  }
  const url = new URL(field("url", 2048, true));
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.href.length > 2048
  )
    throw Error();
  return {
    company: field("company", 240, true),
    title: field("title", 240, true),
    location: field("location"),
    description: field("description", 40000),
    url: url.href,
  };
}
