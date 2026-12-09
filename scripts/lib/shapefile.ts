/**
 * A minimal reader for the parts of an ESRI shapefile that the country
 * borders need: polygon records from the `.shp` file and attribute records
 * from the `.dbf` file (dBASE III). It reads only what Natural Earth's
 * admin-0 layer uses and refuses anything else, rather than guessing.
 *
 * Format: ESRI Shapefile Technical Description (1998). The main file header
 * is 100 bytes; each record has an 8-byte big-endian header (number and
 * content length in 16-bit words) followed by little-endian content.
 */

export type Ring = [longitude: number, latitude: number][];

const polygonShapeTypes = new Set([5, 15, 25]); // Polygon, PolygonZ, PolygonM

/** Polygon rings per record, in record order; a null shape has no rings. */
export function readShapefilePolygons(bytes: Uint8Array): Ring[][] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 100 || view.getInt32(0, false) !== 9994) {
    throw new Error("Not a shapefile: the file code is not 9994.");
  }
  const fileShapeType = view.getInt32(32, true);
  if (!polygonShapeTypes.has(fileShapeType)) {
    throw new Error(`Expected polygons, found shape type ${fileShapeType}.`);
  }
  const fileLength = view.getInt32(24, false) * 2;
  const end = Math.min(fileLength, bytes.byteLength);
  const records: Ring[][] = [];
  let offset = 100;
  while (offset + 8 <= end) {
    const contentLength = view.getInt32(offset + 4, false) * 2;
    const content = offset + 8;
    if (content + contentLength > end) {
      throw new Error(`Record ${records.length + 1} runs past the file end.`);
    }
    const shapeType = view.getInt32(content, true);
    if (shapeType === 0) {
      records.push([]);
    } else if (polygonShapeTypes.has(shapeType)) {
      const partCount = view.getInt32(content + 36, true);
      const pointCount = view.getInt32(content + 40, true);
      const parts = Array.from({ length: partCount }, (_, index) =>
        view.getInt32(content + 44 + index * 4, true),
      );
      const points = content + 44 + partCount * 4;
      if (points + pointCount * 16 > content + contentLength) {
        throw new Error(`Record ${records.length + 1} has too many points.`);
      }
      records.push(
        parts.map((start, index) => {
          const stop = parts[index + 1] ?? pointCount;
          const ring: Ring = [];
          for (let point = start; point < stop; point += 1) {
            const at = points + point * 16;
            ring.push([
              view.getFloat64(at, true),
              view.getFloat64(at + 8, true),
            ]);
          }
          return ring;
        }),
      );
    } else {
      throw new Error(
        `Record ${records.length + 1} has shape type ${shapeType}.`,
      );
    }
    offset = content + contentLength;
  }
  return records;
}

/** Attribute records as text, trimmed of space and NUL padding. */
export function readDbfRecords(bytes: Uint8Array): Record<string, string>[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.byteLength < 32) throw new Error("Not a dBASE file.");
  const recordCount = view.getUint32(4, true);
  const headerLength = view.getUint16(8, true);
  const recordLength = view.getUint16(10, true);
  const fields: { name: string; length: number }[] = [];
  const decoder = new TextDecoder("utf-8");
  for (
    let offset = 32;
    offset < headerLength - 1 && bytes[offset] !== 0x0d;
    offset += 32
  ) {
    const nameBytes = bytes.subarray(offset, offset + 11);
    const nul = nameBytes.indexOf(0);
    fields.push({
      name: decoder.decode(nul >= 0 ? nameBytes.subarray(0, nul) : nameBytes),
      length: bytes[offset + 16]!,
    });
  }
  if (headerLength + recordCount * recordLength > bytes.byteLength) {
    throw new Error("The dBASE records run past the file end.");
  }
  const records: Record<string, string>[] = [];
  for (let index = 0; index < recordCount; index += 1) {
    let offset = headerLength + index * recordLength + 1; // skip deletion flag
    const record: Record<string, string> = {};
    for (const field of fields) {
      record[field.name] = decoder
        .decode(bytes.subarray(offset, offset + field.length))
        .replace(/[\0\s]+$/u, "")
        .replace(/^\s+/u, "");
      offset += field.length;
    }
    records.push(record);
  }
  return records;
}
