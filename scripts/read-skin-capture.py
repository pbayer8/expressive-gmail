#!/usr/bin/env python3
"""Read site-skin captures (src/sites/capture.ts) out of a Chromium profile's extension storage.

usage: read-skin-capture.py <Local Extension Settings/<extension id> dir> <out dir>

Writes <name>.<n>.txt for each page state and <name>.css for the site's stylesheets. Reads the LevelDB
write-ahead logs and tables (snappy-compressed blocks) directly, so it needs nothing installed and works
while the browser is running.
"""

import base64
import gzip
import json
import os
import struct
import sys


def varint(buf, pos):
    result = shift = 0
    while True:
        b = buf[pos]
        pos += 1
        result |= (b & 0x7F) << shift
        if b < 0x80:
            return result, pos
        shift += 7


def snappy(data):
    length, pos = varint(data, 0)
    out = bytearray()
    while pos < len(data):
        tag = data[pos]
        pos += 1
        kind = tag & 3
        if kind == 0:
            n = tag >> 2
            if n >= 60:
                extra = n - 59
                n = int.from_bytes(data[pos:pos + extra], 'little')
                pos += extra
            n += 1
            out += data[pos:pos + n]
            pos += n
            continue
        if kind == 1:
            n = ((tag >> 2) & 7) + 4
            offset = ((tag >> 5) << 8) | data[pos]
            pos += 1
        elif kind == 2:
            n = (tag >> 2) + 1
            offset = int.from_bytes(data[pos:pos + 2], 'little')
            pos += 2
        else:
            n = (tag >> 2) + 1
            offset = int.from_bytes(data[pos:pos + 4], 'little')
            pos += 4
        for _ in range(n):
            out.append(out[-offset])
    assert len(out) == length
    return bytes(out)


def log_records(path):
    data = open(path, 'rb').read()
    block, pos, pending = 32768, 0, b''
    while pos + 7 <= len(data):
        left = block - pos % block
        if left < 7:
            pos += left
            continue
        _, length, kind = struct.unpack('<IHB', data[pos:pos + 7])
        chunk = data[pos + 7:pos + 7 + length]
        pos += 7 + length
        if kind == 0 and length == 0:
            pos += block - pos % block
            continue
        if kind == 1:
            yield chunk
        elif kind == 2:
            pending = chunk
        elif kind == 3:
            pending += chunk
        elif kind == 4:
            yield pending + chunk
            pending = b''


def batch_entries(batch):
    seq, count = struct.unpack('<QI', batch[:12])
    pos = 12
    for i in range(count):
        tag = batch[pos]
        pos += 1
        klen, pos = varint(batch, pos)
        key = batch[pos:pos + klen]
        pos += klen
        value = None
        if tag == 1:
            vlen, pos = varint(batch, pos)
            value = batch[pos:pos + vlen]
            pos += vlen
        yield seq + i, key, value


def table_entries(path):
    data = open(path, 'rb').read()
    footer = data[-48:]
    _, pos = varint(footer, 0)
    _, pos = varint(footer, pos)
    index_off, pos = varint(footer, pos)
    index_size, _ = varint(footer, pos)

    def block_at(off, size):
        raw, kind = data[off:off + size], data[off + size]
        return snappy(raw) if kind == 1 else raw

    def entries(blk):
        restarts = struct.unpack('<I', blk[-4:])[0]
        end, pos, last = len(blk) - 4 - 4 * restarts, 0, b''
        while pos < end:
            shared, pos = varint(blk, pos)
            unshared, pos = varint(blk, pos)
            vlen, pos = varint(blk, pos)
            key = last[:shared] + blk[pos:pos + unshared]
            pos += unshared
            yield key, blk[pos:pos + vlen]
            pos += vlen
            last = key

    for _, handle in entries(block_at(index_off, index_size)):
        off, p = varint(handle, 0)
        size, _ = varint(handle, p)
        for ikey, value in entries(block_at(off, size)):
            trailer = struct.unpack('<Q', ikey[-8:])[0]
            yield trailer >> 8, ikey[:-8], value if trailer & 0xFF == 1 else None


def main(db, out):
    latest = {}
    for name in sorted(os.listdir(db)):
        path = os.path.join(db, name)
        rows = []
        if name.endswith('.log'):
            for batch in log_records(path):
                rows += batch_entries(batch)
        elif name.endswith('.ldb'):
            rows = table_entries(path)
        for seq, key, value in rows:
            k = key.decode('utf-8', 'replace')
            if k.startswith('bg.capture.') and (k not in latest or latest[k][0] < seq):
                latest[k] = (seq, value)
    os.makedirs(out, exist_ok=True)
    for key, (_, value) in sorted(latest.items()):
        if value is None:
            continue
        text = gzip.decompress(base64.b64decode(json.loads(value))).decode()
        name = key[len('bg.capture.'):]
        file = os.path.join(out, name + ('' if name.endswith('.css') else '.txt'))
        open(file, 'w').write(text)
        print(file, len(text), text.splitlines()[0][:160] if text else '')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
