'use strict';
// Synthetic inputs shared by the member AI tests and the evaluation. No real
// member, photo or provider response is used anywhere in this folder.

const segment = (marker, body) => {
  const data = Buffer.from(body, 'latin1');
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(data.length + 2, 2);
  return Buffer.concat([head, data]);
};
// Structurally valid JPEG segments with meaningless picture data.
function fakeJpeg({ width = 1280, height = 960, frame = 0xc0, frames = 1, scans = 1, before = [], between = [], after = '' }) {
  const sof = Buffer.from([8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 17, 0, 2, 17, 1, 3, 17, 1]);
  const scan = Buffer.concat([segment(0xda, '\x03\x01\x00\x02\x11\x03\x11\x00\x3f\x00'), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 5])]);
  const parts = [Buffer.from([0xff, 0xd8]), ...before, segment(0xdb, '\x00'.repeat(65))];
  for (let i = 0; i < frames; i++) parts.push(segment(frame, sof.toString('latin1')));
  for (let i = 0; i < scans; i++) parts.push(...(i ? between : []), scan);
  return Buffer.concat([...parts, Buffer.from([0xff, 0xd9]), Buffer.from(after)]);
}
// A completed structured response in the provider's shape.
const answer = (value, usage = { input_tokens: 900, output_tokens: 80 }) => ({
  stop_reason: 'end_turn', usage, content: [{ type: 'text', text: JSON.stringify(value) }]
});
module.exports = { segment, fakeJpeg, answer };
