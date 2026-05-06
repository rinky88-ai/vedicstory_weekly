const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

function getZipEntries(buffer) {
  const entries = new Map();
  let offset = 0;

  while (offset < buffer.length) {
    const signature = buffer.readUInt32LE(offset);
    if (signature !== 0x04034b50) {
      break;
    }

    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLength = buffer.readUInt16LE(offset + 26);
    const extraFieldLength = buffer.readUInt16LE(offset + 28);
    const fileName = buffer
      .subarray(offset + 30, offset + 30 + fileNameLength)
      .toString("utf8");
    const dataStart = offset + 30 + fileNameLength + extraFieldLength;
    const compressedData = buffer.subarray(dataStart, dataStart + compressedSize);

    let content;
    if (compressionMethod === 0) {
      content = compressedData;
    } else if (compressionMethod === 8) {
      content = zlib.inflateRawSync(compressedData);
    } else {
      throw new Error(`Unsupported XLSX compression method: ${compressionMethod}`);
    }

    entries.set(fileName, content.toString("utf8"));
    offset = dataStart + compressedSize;
  }

  return entries;
}

function readSharedStrings(xml) {
  const strings = [];
  const items = xml.match(/<si[\s\S]*?<\/si>/g) || [];

  for (const item of items) {
    const textParts = [...item.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((match) =>
      decodeXml(match[1]),
    );
    strings.push(textParts.join(""));
  }

  return strings;
}

function decodeXml(value) {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function excelDateToIso(serial) {
  const utcDays = Number(serial);
  const epoch = Date.UTC(1899, 11, 30);
  const date = new Date(epoch + utcDays * 86400000);
  return date.toISOString().slice(0, 10);
}

function parseSheetRows(xml, sharedStrings) {
  const rows = [];
  const rowMatches = xml.match(/<row[\s\S]*?<\/row>/g) || [];

  for (const rowXml of rowMatches) {
    const cellMap = {};
    const cellMatches = rowXml.match(/<c[\s\S]*?<\/c>/g) || [];
    for (const cellXml of cellMatches) {
      const refMatch = cellXml.match(/r="([A-Z]+)\d+"/);
      const typeMatch = cellXml.match(/t="([^"]+)"/);
      const valueMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
      if (!refMatch || !valueMatch) {
        continue;
      }

      const col = refMatch[1];
      let value = valueMatch[1];
      if (typeMatch?.[1] === "s") {
        value = sharedStrings[Number(value)] || "";
      }

      cellMap[col] = value;
    }

    rows.push(cellMap);
  }

  return rows;
}

function readWorkbook(fileName) {
  const workbookPath = path.join(process.cwd(), fileName);
  const fileBuffer = fs.readFileSync(workbookPath);
  const entries = getZipEntries(fileBuffer);
  const sharedStrings = readSharedStrings(entries.get("xl/sharedStrings.xml") || "");
  const rows = parseSheetRows(entries.get("xl/worksheets/sheet1.xml") || "", sharedStrings);

  return rows.slice(1).map((row) => ({
    publishDate: excelDateToIso(row.A),
    day: row.B,
    storyTitle: row.C,
    shortDescription: row.D,
    source: row.E,
    defaultMoral: row.F,
  }));
}

module.exports = {
  readWorkbook,
};
