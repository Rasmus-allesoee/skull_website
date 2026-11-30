/** Small local diagnostic texture. Never modifies the imported texture or UVs. */
export function createUvChecker() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const context = canvas.getContext("2d")!;
  const count = 8;
  const cell = canvas.width / count;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = "bold 32px sans-serif";
  for (let y = 0; y < count; y++)
    for (let x = 0; x < count; x++) {
      context.fillStyle = `hsl(${(x * 360) / count} 60% ${(x + y) % 2 ? 65 : 38}%)`;
      context.fillRect(x * cell, y * cell, cell, cell);
      context.strokeStyle = "#17201b";
      context.lineWidth = 2;
      context.strokeRect(x * cell, y * cell, cell, cell);
      context.fillStyle = (x + y) % 2 ? "#101510" : "#ffffff";
      context.fillText(
        `${String.fromCharCode(65 + y)}${x + 1}`,
        (x + 0.5) * cell,
        (y + 0.5) * cell,
      );
      context.beginPath();
      context.moveTo((x + 0.5) * cell, (y + 0.85) * cell);
      context.lineTo((x + 0.8) * cell, (y + 0.85) * cell);
      context.lineTo((x + 0.7) * cell, (y + 0.75) * cell);
      context.stroke();
    }
  return canvas;
}
