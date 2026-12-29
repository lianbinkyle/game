// MossRoute — 游戏入口：装配引擎 + 玩法，驱动主循环
// 用法：浏览器打开 web/index.html（需通过 tools/serve.js 起本地服务）

import { Renderer, QUALITY_PRESETS } from '../engine/render/renderer.js';
import { MaterialSystem } from '../engine/render/materials.js';
import { createLevel, TaskSystem, applyAssetLayout } from './world/level.js';
import { buildScene, updateTruckParts } from './render/scene.js';
import { Vehicle } from './physics/vehicle.js';
import { TerrainField } from './physics/terrain.js';
import { FollowCamera } from './render/camera.js';
import { InputSystem } from './ui/input.js';
import { HUD } from './ui/hud.js';
import { m4, clamp } from '../engine/core/math.js';
import { SURFACE_PROPS } from './physics/terrain.js';

const QUALITY_ORDER = ['low', 'medium', 'high'];

async function boot() {
  const canvas = document.getElementById('gl');
  const loading = document.getElementById('loading');
  const loadingText = document.getElementById('loading-text');

  const setLoading = (msg) => { if (loadingText) loadingText.textContent = msg; };

  setLoading('初始化 WebGL2 渲染器…');
  const quality = detectQuality();
  const renderer = new Renderer(canvas, { quality, shaderBase: new URL('../engine/render/shaders/', import.meta.url).href });
  await renderer.init();

  setLoading('加载材质…');
  const materials = new MaterialSystem(renderer.ctx, new URL('../assets/scene/', import.meta.url).href);
  try {
    const res = await fetch(new URL('../assets/scene/materials.json', import.meta.url).href);
    if (res.ok) await materials.loadFromJson(await res.json());
  } catch (err) {
    console.warn('[game] materials.json 不可用，使用程序化材质：' + err.message);
  }
  renderer.setMaterials(materials);

  setLoading('构建关卡…');
  const level = createLevel(20261228);

  // 关卡布局：优先采用 Blender 导出的 level.json，
  // 这样任务点/集散点与画面里的木屋、仓库一一对应。
  try {
    const layoutRes = await fetch(new URL('../assets/scene/level.json', import.meta.url).href);
    if (layoutRes.ok) {
      const layout = await layoutRes.json();
      applyAssetLayout(level, layout);
      console.log(`[game] 使用 Blender 关卡布局：${level.targets.length} 个配送点，`
        + `${level.obstacles.length} 个碰撞体`);
    }
  } catch (err) {
    console.warn('[game] level.json 不可用，使用程序化关卡布局：' + err.message);
  }

  setLoading('装载场景资源…');
  const scene = await buildScene(renderer, level);

  // 地形物理数据：优先用 Blender 导出的高度图，否则用关卡自带的高度场
  let terrain = level.terrain;
  try {
    terrain = await TerrainField.load(new URL('../assets/scene/', import.meta.url).href);
  } catch (err) {
    console.warn('[game] terrain_height.bin 不可用，使用程序化高度场');
  }

  // --- 玩法对象
  const vehicle = new Vehicle();
  // 出生点：Blender 布局给出车辆在路面上的停靠点，否则退回集散点
  const spawn = level.startPos || { x: level.depot.x, z: level.depot.z };
  const startY = terrain.heightAt(spawn.x, spawn.z) + 0.45;
  vehicle.reset(spawn.x, startY, spawn.z, level.startYaw);

  const hud = new HUD(document);
  const tasks = new TaskSystem(level, (evt) => {
    if (evt.type === 'pickup') {
      vehicle.setCargo(evt.cargo * 90);
      hud.toast(`装货 ${evt.cargo} 件 → ${evt.target.name}`);
    } else if (evt.type === 'delivered') {
      hud.toast(`送达！累计 ${evt.count} 单`);
    }
  });

  const camera = new FollowCamera();
  const input = new InputSystem();
  const camera3 = {
    position: new Float32Array([0, 0, 0]),
    target: new Float32Array([0, 0, 0]),
    up: new Float32Array([0, 1, 0]),
    fov: 1.0, near: 0.15, far: 220,
    focusDistance: 8, focusRange: 12, aperture: 0.5, bloomStrength: 0.45,
  };

  const state = {
    paused: false,
    started: performance.now(),
    lastTime: performance.now(),
    acc: 0,
  };

  // --- 交互
  input.onAction = (action) => {
    if (action === 'reset') {
      const y = terrain.heightAt(spawn.x, spawn.z) + 0.45;
      vehicle.reset(spawn.x, y, spawn.z, level.startYaw);
      hud.toast('已回到集散点');
    } else if (action === 'camera') {
      const mode = camera.toggleMode();
      hud.toast(mode === 'hood' ? '驾驶位视角' : '跟随视角');
    } else if (action === 'qualityUp' || action === 'qualityDown') {
      const idx = QUALITY_ORDER.indexOf(renderer.qualityName);
      const next = clamp(idx + (action === 'qualityUp' ? 1 : -1), 0, QUALITY_ORDER.length - 1);
      renderer.setQuality(QUALITY_ORDER[next]);
      hud.toast(`画质：${QUALITY_PRESETS[renderer.qualityName].label}`);
    } else if (action === 'pause') {
      state.paused = !state.paused;
      hud.toast(state.paused ? '已暂停' : '继续');
    }
  };

  const touchRoot = document.getElementById('touch-controls');
  if (touchRoot) input.attachTouch(touchRoot);
  if (matchMedia('(pointer: coarse)').matches) input.setTouchEnabled(true);

  window.addEventListener('resize', () => renderer.resize());
  document.addEventListener('visibilitychange', () => { if (document.hidden) state.paused = true; });

  // --- 调试接口（Playwright 自动化用）
  const api = {
    version: '1.0.0',
    ready: false,
    game: { vehicle, tasks, level, renderer, scene, camera, terrain },
    debug: {
      getStats() {
        const s = renderer.stats;
        return {
          fps: s.fps, frameMs: s.frameMs, frameMsP95: s.frameMsP95,
          drawCalls: s.drawCalls, triangles: s.triangles, instances: s.instances,
          textureBytes: s.textureBytes, programs: s.programs, culled: s.culled,
          culledInstances: s.culledInstances || 0,
          probeFrame: !!s.probeFrame,
          resolutionScale: s.resolutionScale ?? 1,
          speedKmh: vehicle.speedKmh, quality: renderer.qualityName,
          position: Array.from(vehicle.position), delivered: tasks.delivered,
          time: tasks.time, state: tasks.state,
        };
      },
      setInput(inputState) {
        if (inputState) {
          Object.assign(input, {
            touchThrottle: inputState.throttle ?? 0,
            touchBrake: inputState.brake ?? 0,
            touchSteer: inputState.steer ?? 0,
            touchEnabled: true,
          });
          if (!touchRoot) return;
          touchRoot.classList.add('active');
        }
        return true;
      },
      teleport(x, z) {
        vehicle.position[0] = x;
        vehicle.position[2] = z;
        vehicle.position[1] = terrain.heightAt(x, z) + 0.5;
        vehicle.velocity[0] = vehicle.velocity[2] = 0;
        return true;
      },
      setQuality(name) {
        if (!QUALITY_PRESETS[name]) return false;
        renderer.setQuality(name);
        return true;
      },
      setTouchUI(on) {
        input.setTouchEnabled(!!on);
        return true;
      },
      /** 开关动态阴影（低端设备可关掉，省一个 Pass） */
      setShadows(on) {
        renderer.shadowsEnabled = !!on;
        return renderer.shadowsEnabled;
      },
      /** 手动设置动态分辨率倍率（0.5 ~ 1.0），关掉自适应 */
      setResolutionScale(s) {
        adaptive.enabled = false;
        return renderer.setResolutionScale(s);
      },
      /** 开关动态分辨率自适应 */
      setAdaptiveResolution(on) {
        adaptive.enabled = !!on;
        return adaptive.enabled;
      },
      /**
       * 调整某类实例的距离淡出区间（米）。
       * 传 null 关闭该类实例的淡出/剔除。
       */
      setInstanceFade(name, start, end) {
        let hit = 0;
        for (const set of scene.instances) {
          if (set.name !== name) continue;
          set.fadeBase = start === null ? [0, 0] : [start, end];
          hit++;
        }
        return hit;
      },
      /**
       * 锁定到 Blender 参考图使用的同一台相机，让实时渲染能与 Cycles 参考图
       * 在同一机位下做像素级对比。
       *
       * camera.json 里的坐标是 **Blender Z-up**，需要按 (bx, bz, -by) 转成引擎 Y-up。
       * 传 null 解除锁定，恢复跟随相机。
       */
      async setReferenceCamera(name) {
        if (!name) { camera.setFixedPose(null); return { ok: true, camera: null }; }
        let doc = api.debug._refCams;
        if (!doc) {
          const res = await fetch(new URL('../assets/reference/camera.json', import.meta.url).href);
          if (!res.ok) throw new Error(`参考相机文件缺失：${res.status}`);
          doc = await res.json();
          api.debug._refCams = doc;
        }
        const cam = (doc.cameras || []).find((c) => c.name === name);
        if (!cam) throw new Error(`没有名为 ${name} 的参考相机`);
        // Blender Z-up → 引擎 Y-up
        const toEngine = (v) => [v[0], v[2], -v[1]];
        // camera.json 里的 fov 是**水平** FOV（按 sensorWidth=36mm 算），
        // 引擎的 perspective() 用的是**垂直** FOV，必须换算过去，
        // 否则实时画面会比参考图宽很多、物体明显偏小。
        const res = cam.resolution || [1280, 720];
        const aspect = res[0] / res[1];
        const fovY = 2 * Math.atan(Math.tan(cam.fov / 2) / aspect);
        const pose = {
          position: toEngine(cam.position),
          target: toEngine(cam.target),
          fov: fovY,
        };
        camera.setFixedPose(pose);
        return { ok: true, camera: name, pose, fovYDegrees: (fovY * 180) / Math.PI };
      },
      referenceCameras() {
        const doc = api.debug._refCams;
        return (doc && doc.cameras ? doc.cameras : []).map((c) => ({
          name: c.name, file: c.file, fovDegrees: c.fovDegrees, resolution: c.resolution,
        }));
      },
      capabilities() {
        return {
          renderer: renderer.ctx.rendererName,
          compressedFormat: renderer.ctx.preferredCompressedFormat(),
          astc: !!renderer.ctx.ext.astc,
          etc: !!renderer.ctx.ext.etc,
          floatBuffer: !!renderer.ctx.ext.colorBufferFloat,
          sceneSource: scene.source,
          quality: renderer.qualityName,
          maxAniso: renderer.ctx.maxAniso,
        };
      },
    },
  };
  // 顶层也暴露一份 capabilities，方便自动化脚本用 MCR.capabilities() 调用
  api.capabilities = () => api.debug.capabilities();
  window.MCR = api;

  // --- 主循环
  const truckMatrix = m4.create();
  let elapsed = 0;

  // ------------------------------------------------------------ 动态分辨率
  // 移动端按「帧时间」而不是「画质档」来兜底：帧率掉下去就降采样，
  // 帧率富余再升回来。档位是静态的，设备性能差异很大，只有动态分辨率
  // 能把「稳定 30 FPS」这条线守住。
  const RES_STEPS = [1.0, 0.9, 0.8, 0.7, 0.6, 0.5];
  const adaptive = {
    enabled: true,
    index: 0,
    timer: 0,
    accum: 0,
    frames: 0,
    cooldown: 0,
    // 下调阈值：平均帧时间 > 24ms（约 42 FPS 掉帧）
    downMs: 0.024,
    // 上调阈值：平均帧时间 < 13.5ms（稳定 60 FPS 且有余量）
    upMs: 0.0135,
  };

  function adaptResolution(dt) {
    if (!adaptive.enabled) return;
    // 换档会重建渲染目标，那一帧必然很慢。
    // 不加冷静期的话，适配器会把自己的副作用当成性能问题继续降档，
    // 形成「降档 → 重建 → 更慢 → 再降档」的抖动。
    if (adaptive.cooldown > 0) {
      adaptive.cooldown -= dt;
      adaptive.timer = 0; adaptive.accum = 0; adaptive.frames = 0;
      return;
    }
    adaptive.timer += dt;
    // 反射探针重拍那一帧要把场景重画 6 遍，是周期性尖峰，不代表稳态性能
    if (renderer.stats.probeFrame) return;
    adaptive.accum += dt;
    adaptive.frames++;
    if (adaptive.timer < 1.5) return;
    const avg = adaptive.accum / Math.max(1, adaptive.frames);
    adaptive.timer = 0; adaptive.accum = 0; adaptive.frames = 0;
    if (avg > adaptive.downMs && adaptive.index < RES_STEPS.length - 1) {
      adaptive.index++;
      renderer.setResolutionScale(RES_STEPS[adaptive.index]);
      adaptive.cooldown = 4;
    } else if (avg < adaptive.upMs && adaptive.index > 0) {
      adaptive.index--;
      renderer.setResolutionScale(RES_STEPS[adaptive.index]);
      adaptive.cooldown = 8;   // 升档更保守，避免来回摆
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dtRaw = (now - state.lastTime) / 1000;
    state.lastTime = now;
    const dt = clamp(dtRaw, 0, 0.05);
    renderer.beginFrame(now);

    if (!state.paused) {
      elapsed += dt;
      const inputState = input.sample();
      vehicle.update(dt, inputState, terrain, level.obstacles);
      tasks.update(dt, vehicle);

      // 车辆矩阵
      m4.fromYPR(truckMatrix, vehicle.position, vehicle.yaw, vehicle.pitch, vehicle.roll);
      if (scene.truckParts && scene.truckParts.length) {
        // Blender 导出的车辆：车身与车轮分件，由物理矩阵驱动（车轮按里程自转）
        updateTruckParts(scene.truckParts, truckMatrix, vehicle.wheelSpin);
      } else if (scene.truck) {
        scene.truck.matrix.set(truckMatrix);
        scene.truck.bounds.center[0] = vehicle.position[0];
        scene.truck.bounds.center[1] = vehicle.position[1];
        scene.truck.bounds.center[2] = vehicle.position[2];
      }

      // 目标标记环
      if (scene.marker) {
        const c = tasks.current;
        const y = terrain.heightAt(c.x, c.z) + 0.08;
        m4.fromYPR(scene.marker.matrix, [c.x, y, c.z], elapsed * 0.6, 0, 0, 1);
        scene.marker.bounds.center[0] = c.x;
        scene.marker.bounds.center[1] = y;
        scene.marker.bounds.center[2] = c.z;
      }

      camera.update(dt, vehicle, terrain);
    }

    camera.applyTo(camera3, elapsed);
    renderer.render(scene, camera3, elapsed, dt);
    renderer.endFrame();
    adaptResolution(dt);

    // HUD
    const surf = SURFACE_PROPS[vehicle.lastSurface];
    const headingErr = tasks.headingError(vehicle);
    hud.update({
      speedKmh: vehicle.speedKmh,
      cargo: tasks.cargo,
      targetName: (tasks.isPickup ? '取货 @ ' : '送达 @ ') + tasks.current.name,
      distance: tasks.distanceTo(vehicle),
      time: tasks.time,
      delivered: tasks.delivered,
      quality: QUALITY_PRESETS[renderer.qualityName].label,
      fps: renderer.stats.fps,
      surface: surf ? surf.name : '--',
      hint: tasks.isPickup ? '开回集散点装货' : (headingErr > 0.35 ? '← 右转' : (headingErr < -0.35 ? '右转 →' : '直行')),
    });
    hud.tick(dt);
  }

  setLoading('就绪');
  if (loading) loading.classList.add('hidden');
  api.ready = true;
  requestAnimationFrame(frame);
}

/** 依据设备粗略选择画质档位 */
function detectQuality() {
  const ua = navigator.userAgent;
  const mobile = /Android|iPhone|iPad|iPod/i.test(ua);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (mobile && (cores <= 4 || mem <= 3)) return 'low';
  if (mobile) return 'medium';
  return cores >= 8 && mem >= 8 ? 'high' : 'medium';
}

boot().catch((err) => {
  console.error(err);
  const loading = document.getElementById('loading');
  const text = document.getElementById('loading-text');
  if (text) text.textContent = '启动失败：' + (err && err.message ? err.message : err);
  if (loading) loading.classList.add('error');
});
