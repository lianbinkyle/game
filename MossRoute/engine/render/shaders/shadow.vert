#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUV;
layout(location = 3) in vec2 aUV1;
layout(location = 4) in vec4 aColor;

#ifdef INSTANCED
layout(location = 5) in vec4 iOffsetScale;
layout(location = 6) in vec4 iRot;
layout(location = 7) in vec4 iTint;
#endif

uniform mat4 uModel;
uniform mat4 uLightViewProj;
uniform vec3 uCameraPos;
uniform vec2 uInstanceFade;  // 与主通道同一套距离淡出区间

void main() {
  vec3 pos = aPosition;

#ifdef INSTANCED
  float c = iRot.x;
  float s = iRot.y;
  mat3 rot = mat3(c, 0.0, -s,
                  0.0, 1.0, 0.0,
                  s, 0.0, c);
  pos = rot * (pos * iOffsetScale.w);

  // 阴影必须跟着主通道一起淡出。
  // 否则远处的实例在主通道里已经缩到 0（看不见了），阴影却还是全尺寸，
  // 地面上就会留下一块块「有影无形」的黑斑。
  if (uInstanceFade.y > 0.0) {
    vec3 instWorld = (uModel * vec4(iOffsetScale.xyz, 1.0)).xyz;
    float d = distance(instWorld, uCameraPos);
    float k = 1.0 - smoothstep(uInstanceFade.x, uInstanceFade.y, d);
    pos *= k;
  }
#endif

  vec4 world = uModel * vec4(pos, 1.0);
#ifdef INSTANCED
  // 与主通道一致的世界空间偏移：阴影必须落在实例真正的位置上，
  // 否则会出现「有影无形」或者「有形无影」两种错位。
  world.xyz += iOffsetScale.xyz;
#endif
  gl_Position = uLightViewProj * world;
}
