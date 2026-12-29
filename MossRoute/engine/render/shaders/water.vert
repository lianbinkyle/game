#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;

uniform mat4 uModel;
uniform mat4 uViewProj;
uniform float uTime;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUV;

// 溪流波形：三频叠加，微缩感的关键是"小而密"的水纹
float waveHeight(vec2 p, float t) {
  return sin(p.x * 1.9 + t * 1.4) * 0.030
       + sin(p.y * 2.7 - t * 1.9 + p.x * 0.6) * 0.022
       + sin((p.x + p.y) * 5.3 + t * 3.1) * 0.009
       + sin((p.x - p.y) * 8.7 - t * 4.2) * 0.004;
}

void main() {
  vec3 p = aPosition;
  float h = waveHeight(p.xz, uTime);
  p.y += h;

  // 有限差分求法线
  float e = 0.12;
  float hx = waveHeight(p.xz + vec2(e, 0.0), uTime) - waveHeight(p.xz - vec2(e, 0.0), uTime);
  float hz = waveHeight(p.xz + vec2(0.0, e), uTime) - waveHeight(p.xz - vec2(0.0, e), uTime);
  vec3 n = normalize(vec3(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)));

  vec4 world = uModel * vec4(p, 1.0);
  vWorldPos = world.xyz;
  vNormal = normalize(mat3(uModel) * n);
  vUV = aUV;
  gl_Position = uViewProj * world;
}
