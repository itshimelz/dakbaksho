import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateQrMatrix } from './qr-matrix';

describe('qr-matrix', () => {
  it('generates a valid square QR matrix with finder patterns for /u/BD-1204-AQ23Y URL', () => {
    const url = 'https://dakbaksho.org/u/BD-1204-AQ23Y';
    const matrix = generateQrMatrix(url);
    assert.equal(matrix.length, 29);
    for (const row of matrix) {
      assert.equal(row.length, 29);
    }

    assert.equal(matrix[0][0], true);
    assert.equal(matrix[0][6], true);
    assert.equal(matrix[6][0], true);
    assert.equal(matrix[3][3], true);
    assert.equal(matrix[1][1], false);

    assert.equal(matrix[0][28], true);
    assert.equal(matrix[28][0], true);
    assert.equal(matrix[21][8], true);
  });

  it('scales cleanly to version 5 for 64-byte URLs', () => {
    const longUrl = 'https://dakbaksho.org/u/BD-1204-AQ23Y?source=calling-card-share';
    const matrix = generateQrMatrix(longUrl);
    assert.equal(matrix.length, 37);
    assert.equal(matrix[0].length, 37);
  });
});
