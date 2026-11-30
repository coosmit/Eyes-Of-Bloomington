import { expect, test } from 'vitest';
import { photoLocation } from './photoMetadata';

test('extracts GPS coordinates from JPEG EXIF rational values', async () => {
  const buffer = new ArrayBuffer(160);
  const data = new DataView(buffer);
  const u16 = (offset, value) => data.setUint16(offset, value, true);
  const u32 = (offset, value) => data.setUint32(offset, value, true);
  data.setUint16(0, 0xffd8); data.setUint16(2, 0xffe1); data.setUint16(4, 156);
  data.setUint32(6, 0x45786966); data.setUint16(10, 0);
  u16(12, 0x4949); u16(14, 42); u32(16, 8);
  u16(20, 1); u16(22, 0x8825); u16(24, 4); u32(26, 1); u32(30, 26);
  u16(38, 4);
  u16(40, 1); u16(42, 2); u32(44, 2); data.setUint8(48, 78);
  u16(52, 2); u16(54, 5); u32(56, 3); u32(60, 96);
  u16(64, 3); u16(66, 2); u32(68, 2); data.setUint8(72, 87);
  u16(76, 4); u16(78, 5); u32(80, 3); u32(84, 120);
  [39, 10, 30, 86, 30, 0].forEach((value, index) => { u32(108 + index * 8, value); u32(112 + index * 8, 1); });
  const [longitude, latitude] = await photoLocation({ type: 'image/jpeg', arrayBuffer: async () => buffer });
  expect(latitude).toBeCloseTo(39 + 10 / 60 + 30 / 3600);
  expect(longitude).toBeCloseTo(-86.5);
  expect(await photoLocation({ type: 'image/png' })).toBeNull();
});
