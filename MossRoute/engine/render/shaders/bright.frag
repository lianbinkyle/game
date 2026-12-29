#version 300 es
precision highp float;

in vec2 vUV;
uniform sampler2D uSource;
uniform float uThreshold;
uniform float uKnee;
out vec4 fragColor;

void main() {
  vec3 c = texture(uSource, vUV).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  // 软阈值，避免亮度断层
  float soft = clamp((lum - uThreshold + uKnee) / (2.0 * uKnee + 1e-5), 0.0, 1.0);
  float contrib = max(lum - uThreshold, soft * soft * uKnee) / max(lum, 1e-5);
  fragColor = vec4(c * contrib, 1.0);
}
