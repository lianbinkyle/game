#version 300 es
precision highp float;

// 全屏三角形（gl_VertexID 生成，无需 VBO）
out vec2 vUV;

void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
