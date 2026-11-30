// JPEG EXIF GPS values are rational degrees, minutes and seconds.
export async function photoLocation(file) {
  if (file.type !== 'image/jpeg') return null;
  const data = new DataView(await file.arrayBuffer());
  if (data.byteLength < 4 || data.getUint16(0) !== 0xffd8) return null;
  let offset = 2;
  while (offset + 4 <= data.byteLength) {
    const marker = data.getUint16(offset);
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda || marker === 0xffd9) break;
    const length = data.getUint16(offset + 2);
    if (length < 2 || offset + 2 + length > data.byteLength) break;
    if (marker === 0xffe1 && length >= 14 && data.getUint32(offset + 4) === 0x45786966 && data.getUint16(offset + 8) === 0) {
      const base = offset + 10;
      const end = offset + 2 + length;
      const little = data.getUint16(base) === 0x4949;
      if (!little && data.getUint16(base) !== 0x4d4d) return null;
      const u16 = (position) => { if (position < base || position + 2 > end) throw new Error('Invalid EXIF metadata.'); return data.getUint16(position, little); };
      const u32 = (position) => { if (position < base || position + 4 > end) throw new Error('Invalid EXIF metadata.'); return data.getUint32(position, little); };
      if (u16(base + 2) !== 42) return null;
      const find = (ifd, tag) => {
        const count = u16(ifd);
        for (let i = 0; i < count; i += 1) {
          const entry = ifd + 2 + i * 12;
          if (u16(entry) === tag) return entry;
        }
        return null;
      };
      const gpsEntry = find(base + u32(base + 4), 0x8825);
      if (!gpsEntry) return null;
      const gps = base + u32(gpsEntry + 8);
      const lat = find(gps, 2); const latRef = find(gps, 1);
      const lon = find(gps, 4); const lonRef = find(gps, 3);
      if (!lat || !latRef || !lon || !lonRef) return null;
      const coordinate = (entry, ref, directions) => {
        if (u16(entry + 2) !== 5 || u32(entry + 4) !== 3) return NaN;
        const position = base + u32(entry + 8);
        const part = (at) => u32(at) / u32(at + 4);
        const value = part(position) + part(position + 8) / 60 + part(position + 16) / 3600;
        const direction = String.fromCharCode(data.getUint8(ref + 8));
        if (!directions.includes(direction)) return NaN;
        return direction === 'S' || direction === 'W' ? -value : value;
      };
      const latitude = coordinate(lat, latRef, 'NS');
      const longitude = coordinate(lon, lonRef, 'EW');
      return Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? [longitude, latitude] : null;
    }
    offset += 2 + length;
  }
  return null;
}
