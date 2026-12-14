(function (globalScope) {
  "use strict";

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  const _rgbTmp = [0, 0, 0];

  function lerpRgb(c1, c2, t) {
    _rgbTmp[0] = Math.round(lerp(c1[0], c2[0], t));
    _rgbTmp[1] = Math.round(lerp(c1[1], c2[1], t));
    _rgbTmp[2] = Math.round(lerp(c1[2], c2[2], t));
    return _rgbTmp;
  }

  function sampleRamp5(stops, t) {
    const safeT = Number.isFinite(t) ? t : 0.5;
    const u = clamp(safeT, 0, 1) * 4;
    const idx = Math.min(3, Math.floor(u));
    return lerpRgb(stops[idx], stops[idx + 1], u - idx);
  }

  let _wealthLogLo = 1.6;
  let _wealthLogHi = 5.4;
  const _wealthSortTmp = [];

  function updateWealthRange(sim) {
    const people = sim && sim.people;
    if (!people || people.length === 0) return;
    _wealthSortTmp.length = 0;
    const n = people.length;
    const step = Math.max(1, Math.floor(n / 256));
    for (let i = 0; i < n; i += step) {
      const p = people[i];
      if (p && p.alive) {
        _wealthSortTmp.push(Math.log1p(Math.max(0, p.wealth)));
      }
    }
    if (_wealthSortTmp.length < 4) return;
    _wealthSortTmp.sort((a, b) => a - b);
    const lo = _wealthSortTmp[Math.floor((_wealthSortTmp.length - 1) * 0.05)];
    const hi = _wealthSortTmp[Math.floor((_wealthSortTmp.length - 1) * 0.95)];
    _wealthLogLo = lo;
    _wealthLogHi = Math.max(lo + 1.4, hi);
  }

  const RELIGION_RGB = [
    [229, 178, 68],  // Solari
    [66, 152, 201],  // Aetheri
    [71, 171, 108],  // Verdant
    [196, 92, 138],  // Vesper
    [141, 153, 166]  // Secular
  ];

  const POLITICS_RGB = [
    [217, 78, 78],   // Egalitarian
    [230, 167, 60],  // Liberal
    [236, 233, 223], // Centrist
    [59, 130, 196],  // Conservative
    [163, 91, 181]   // Traditionalist
  ];

  const MORALS_RGB = [
    [52, 211, 153],  // Compassion
    [245, 158, 11],  // Justice
    [56, 189, 248],  // Liberty
    [129, 140, 248], // Order
    [251, 113, 133], // Loyalty
    [192, 132, 252]  // Sanctity
  ];

  // Unified 5-stop scale (Crimson -> Orange -> Yellow -> Emerald -> Mint-Cyan)
  const HEALTH_STOPS = [
    [248, 48, 62],
    [252, 128, 30],
    [250, 214, 42],
    [44, 224, 112],
    [36, 232, 224]
  ];

  // Poor -> Mid -> Affluent follows the exact Health scale
  const WEALTH_STOPS = HEALTH_STOPS;

  // Child (Mint-Cyan) -> Adult (Yellow) -> Elder (Crimson) mirrors Health vitality
  const AGE_STOPS = [
    [36, 232, 224],
    [44, 224, 112],
    [250, 214, 42],
    [252, 128, 30],
    [248, 48, 62]
  ];

  function getAgentRgb(agent, lens) {
    if (lens === "religion") {
      return RELIGION_RGB[agent.religion] || RELIGION_RGB[4];
    }
    if (lens === "morals") {
      return MORALS_RGB[agent.moral] || MORALS_RGB[0];
    }
    if (lens === "wealth") {
      const w = Number.isFinite(agent.wealth) ? agent.wealth : 100;
      const t = clamp((Math.log1p(Math.max(0, w)) - _wealthLogLo) / Math.max(0.8, _wealthLogHi - _wealthLogLo), 0, 1);
      return sampleRamp5(WEALTH_STOPS, t);
    }
    if (lens === "age") {
      const a = Number.isFinite(agent.age) ? agent.age : 25;
      const t = clamp(a / 82, 0, 1);
      return sampleRamp5(AGE_STOPS, t);
    }
    if (lens === "health") {
      const h = Number.isFinite(agent.health) ? agent.health : 0.7;
      if (agent.infected > 0) {
        return lerpRgb([250, 44, 58], [255, 108, 34], clamp((h - 0.30) / 0.55, 0, 1));
      }
      const u = clamp((h - 0.28) / 0.68, 0, 1);
      return sampleRamp5(HEALTH_STOPS, u);
    }
    return POLITICS_RGB[agent.politics] || POLITICS_RGB[2];
  }

  function hexToRgb01(hex) {
    const clean = hex.replace("#", "");
    const num = parseInt(clean, 16);
    return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
  }

  // ---- Shared Golden Hour Atmospheric Sky Color Evaluation ----
  const SKY_COLOR_GLSL = `
    float skyHash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float skyNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      float a = skyHash(i);
      float b = skyHash(i + vec2(1.0, 0.0));
      float c = skyHash(i + vec2(0.0, 1.0));
      float d = skyHash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }

    float cloudFbm(vec2 p) {
      float v = 0.0;
      float amp = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += amp * skyNoise(p);
        p = rot * p * 2.06 + vec2(13.1, 7.7);
        amp *= 0.5;
      }
      return v;
    }

    vec3 evalGoldenSky(vec3 ray, float time, bool withClouds) {
      vec3 sunDir = normalize(vec3(0.65, 0.24, 0.52));
      float elev = ray.y;
      float sunCos = max(dot(ray, sunDir), 0.0);

      vec2 rayXZ = ray.xz;
      float xzLen = length(rayXZ);
      vec2 rayDir2 = xzLen > 1e-4 ? (rayXZ / xzLen) : vec2(0.0, 1.0);
      vec2 sunDir2 = normalize(sunDir.xz);
      float sunAz = max(dot(rayDir2, sunDir2), 0.0);

      // Golden hour zenith-to-horizon color ramp
      vec3 zenithCol = vec3(0.068, 0.132, 0.275);
      vec3 midSkyCol = vec3(0.185, 0.305, 0.468);
      vec3 coolHorizon = vec3(0.305, 0.325, 0.435);
      vec3 warmHorizon = vec3(0.955, 0.555, 0.255);
      vec3 horizonCol = mix(coolHorizon, warmHorizon, pow(sunAz, 1.65) * 0.86 + 0.12);

      float upT = clamp(max(elev, 0.0), 0.0, 1.0);
      vec3 skyCol = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.26, upT));
      skyCol = mix(skyCol, zenithCol, smoothstep(0.22, 0.88, upT));

      // Continuous lower-atmosphere mist ramp across elev = 0 (no sharp horizon seam)
      vec3 deepMist = mix(vec3(0.115, 0.148, 0.245), vec3(0.235, 0.215, 0.285), pow(sunAz, 1.8) * 0.65);
      float downT = smoothstep(0.02, -0.52, elev);
      skyCol = mix(skyCol, deepMist, downT);

      // Mie atmospheric sun halo & warm horizon glow band smoothly feathered below horizon
      float haloMask = smoothstep(-0.24, 0.06, elev);
      skyCol += vec3(1.00, 0.62, 0.28) * pow(sunCos, 5.0) * 0.36 * haloMask;
      skyCol += vec3(1.00, 0.80, 0.46) * pow(sunCos, 42.0) * 0.52 * haloMask;
      float sunDisc = smoothstep(0.9984, 0.9995, sunCos) * smoothstep(-0.025, 0.04, elev);
      skyCol += vec3(1.00, 0.94, 0.80) * sunDisc * 1.45;

      // Drifting backlit golden-hour clouds above horizon
      if (withClouds && elev > 0.006) {
        float cloudT = 1.0 / max(elev, 0.042);
        vec2 cuv = ray.xz * cloudT * 0.36 + vec2(time * 0.007, time * 0.003);
        float cDensity = cloudFbm(cuv);
        float cBand = smoothstep(0.006, 0.11, elev) * (1.0 - smoothstep(0.62, 0.97, elev));
        float cloudMask = smoothstep(0.34, 0.64, cDensity) * cBand * 0.94;
        float sunSide = pow(sunCos, 1.4);
        vec3 cloudShadow = vec3(0.30, 0.33, 0.50);
        vec3 cloudLit = vec3(1.00, 0.80, 0.54);
        vec3 cloudCol = mix(cloudShadow, cloudLit, 0.30 + 0.70 * sunSide);
        // Sun-lit silky rims on thinner cloud edges, deeper shaded cores on thick banks
        float cEdge = smoothstep(0.34, 0.50, cDensity) * (1.0 - smoothstep(0.50, 0.74, cDensity));
        cloudCol += vec3(1.00, 0.86, 0.62) * cEdge * (0.20 + 0.50 * sunSide);
        cloudCol = mix(cloudCol, cloudShadow * 0.92, smoothstep(0.66, 0.92, cDensity) * 0.34);
        skyCol = mix(skyCol, cloudCol, cloudMask);
      }

      // Soft horizon atmospheric scattering belt
      float horizonGlow = exp(-abs(elev) * 10.0);
      skyCol += mix(vec3(0.28, 0.36, 0.52), vec3(1.0, 0.68, 0.36), sunAz) * horizonGlow * 0.18;

      return skyCol;
    }

    vec3 evalMoodSky(vec3 ray, float time, bool withClouds, float tension, float wasteland, float aiGlow) {
      vec3 sky = clamp(evalGoldenSky(ray, time, withClouds), 0.0, 1.0);
      float horizBand = exp(-abs(ray.y) * 8.5);
      float stormT = smoothstep(0.30, 0.95, tension) * 0.58;
      if (stormT > 0.001) {
        vec3 stormZenith = vec3(0.055, 0.048, 0.095);
        vec3 stormEmber = vec3(0.76, 0.25, 0.16);
        vec3 stormTarget = mix(stormZenith, stormEmber, horizBand * 0.85 + 0.10);
        sky = mix(sky, stormTarget, stormT);
      }
      if (wasteland > 0.001) {
        vec3 wasteZenith = vec3(0.24, 0.13, 0.08);
        vec3 wasteHorizon = vec3(0.88, 0.44, 0.16);
        vec3 wasteTarget = mix(wasteZenith, wasteHorizon, horizBand * 0.88 + 0.12);
        sky = mix(sky, wasteTarget, clamp(wasteland, 0.0, 1.0) * 0.68);
      }
      if (aiGlow > 0.001) {
        float band = exp(-pow(abs(ray.y - 0.18) * 6.0, 2.0));
        sky += vec3(0.06, 0.34, 0.42) * band * clamp(aiGlow, 0.0, 1.0) * 0.65;
      }
      return clamp(sky, 0.0, 1.0);
    }
  `;

  // ---- Pass 0: Procedural Golden Hour Atmospheric Sky Dome ----
  const SKY_VS = `#version 300 es
    out vec2 v_ndc;
    void main() {
      vec2 pts[3] = vec2[3](
        vec2(-1.0, -1.0),
        vec2( 3.0, -1.0),
        vec2(-1.0,  3.0)
      );
      v_ndc = pts[gl_VertexID];
      gl_Position = vec4(v_ndc, 0.9999, 1.0);
    }
  `;

  const SKY_FS = `#version 300 es
    precision highp float;

    uniform vec3 u_camForward;
    uniform vec3 u_camRight;
    uniform vec3 u_camUp;
    uniform float u_aspect;
    uniform float u_tanHalfFov;
    uniform float u_time;
    uniform float u_tension;
    uniform float u_wasteland;
    uniform float u_aiGlow;

    in vec2 v_ndc;
    out vec4 fragColor;

    ${SKY_COLOR_GLSL}

    void main() {
      vec3 ray = normalize(
        u_camForward +
        u_camRight * (v_ndc.x * u_aspect * u_tanHalfFov) +
        u_camUp * (v_ndc.y * u_tanHalfFov)
      );
      fragColor = vec4(evalMoodSky(ray, u_time, true, u_tension, u_wasteland, u_aiGlow), 1.0);
    }
  `;

  // ---- Pass 1: Physical 3D Architectural Base Plate ----
  const PLATE_VS = `#version 300 es
    in vec3 a_pos;
    in vec3 a_nrm;

    uniform mat4 u_vp;

    out vec3 v_pos;
    out vec3 v_nrm;

    void main() {
      gl_Position = u_vp * vec4(a_pos, 1.0);
      v_pos = a_pos;
      v_nrm = a_nrm;
    }
  `;

  const PLATE_FS = `#version 300 es
    precision highp float;

    uniform vec2 u_dims;
    uniform vec3 u_camPos;
    uniform sampler2D u_heatmapTex;
    uniform sampler2D u_landMap;
    uniform float u_grid;
    uniform float u_time;
    uniform float u_showHeatmap;
    uniform int u_spotCount;
    uniform vec4 u_spots[6]; // x, z, radius, pulseAlpha
    uniform vec3 u_basinCol;
    uniform vec3 u_borderCol;
    uniform float u_tension;
    uniform float u_wasteland;
    uniform float u_aiGlow;

    in vec3 v_pos;
    in vec3 v_nrm;

    out vec4 fragColor;

    ${SKY_COLOR_GLSL}

    float gridLine(vec2 p, float stepSize) {
      vec2 coord = p / stepSize;
      vec2 deriv = max(fwidth(coord), vec2(1e-5));
      vec2 grid = abs(fract(coord - 0.5) - 0.5) / (deriv * 0.68);
      float line = min(grid.x, grid.y);
      float raw = 1.0 - min(line, 1.0);
      float pxPerCell = 1.0 / max(deriv.x, deriv.y);
      float fade = smoothstep(2.0, 6.2, pxPerCell);
      return raw * fade;
    }

    float terrainHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    float terrainNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(terrainHash(i), terrainHash(i + vec2(1.0, 0.0)), u.x),
        mix(terrainHash(i + vec2(0.0, 1.0)), terrainHash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float microHeight(vec2 xz) {
      float n1 = terrainNoise(xz * 0.032);
      float n2 = terrainNoise(xz * 0.088 + vec2(17.3, 9.1));
      float r3 = 1.0 - abs(terrainNoise(xz * 0.210 + vec2(41.7, 23.4)) * 2.0 - 1.0);
      return n1 * 0.48 + n2 * 0.32 + r3 * r3 * 0.20;
    }

    void main() {
      vec3 n = normalize(v_nrm);
      vec3 lightDir = normalize(vec3(0.58, 0.66, 0.46));
      float diff = max(dot(n, lightDir), 0.0);
      vec3 lightTerm = vec3(0.52, 0.56, 0.66) + vec3(1.06, 0.88, 0.68) * (0.64 * diff);
      float camDist = length(u_camPos - v_pos);
      vec2 outVec = max(max(-v_pos.xz, v_pos.xz - u_dims), vec2(0.0));
      float outDist = length(outVec);
      float insideMask = smoothstep(28.0, 0.0, outDist);
      vec3 fogSkyCol = evalMoodSky(normalize(v_pos - u_camPos), 0.0, false, u_tension, u_wasteland, u_aiGlow);
      float edgeDist = min(min(v_pos.x, u_dims.x - v_pos.x), min(v_pos.z, u_dims.y - v_pos.z));
      float innerMist = smoothstep(130.0, 0.0, max(edgeDist, 0.0)) * 0.14;
      float edgeFog = smoothstep(0.0, 960.0, outDist);
      float distFog = smoothstep(1500.0, 5500.0, camDist) * 0.64;
      float fogAmt = clamp(1.0 - (1.0 - edgeFog) * (1.0 - distFog) * (1.0 - innerMist), 0.0, 1.0);

      // Top terrain surface vs extruded architectural skirt walls
      if (n.y > 0.35) {
        float plazaFlat = 1.0;
        for (int i = 0; i < 6; i++) {
          if (i >= u_spotCount) break;
          float sd = length(v_pos.xz - u_spots[i].xy);
          plazaFlat = min(plazaFlat, smoothstep(66.0, 86.0, sd));
        }
        vec3 rakingSun = normalize(vec3(0.68, 0.46, 0.52));
        vec3 backFill = normalize(vec3(-0.62, 0.38, -0.56));
        float bumpStrength = (1.0-smoothstep(120.0, 800.0, camDist)) * plazaFlat * 0.32;
        float mh = 0.5;
        vec3 nSurf = n;
        if (bumpStrength > 0.02) {
          mh = microHeight(v_pos.xz);
          float mhDx = microHeight(v_pos.xz + vec2(2.4, 0.0)) - mh;
          float mhDz = microHeight(v_pos.xz + vec2(0.0, 2.4)) - mh;
          nSurf = normalize(n + vec3(-mhDx * bumpStrength, 0.0, -mhDz * bumpStrength));
        } else if (plazaFlat > 0.01 && camDist < 2600.0) {
          mh = microHeight(v_pos.xz);
        }
        float diffSurf = max(dot(nSurf, rakingSun), 0.0);
        float diffBack = max(dot(nSurf, backFill), 0.0);
        vec3 lightSurf = vec3(0.28, 0.32, 0.42) + vec3(1.18, 0.94, 0.72) * (1.02 * diffSurf) + vec3(0.22, 0.32, 0.48) * (0.34 * diffBack);

        vec4 land = texture(u_landMap,v_pos.xz/u_dims);
        float bank = land.r*255.0-128.0;
        float patchNoise = terrainNoise(v_pos.xz*0.0047 + 0.86*terrainNoise(v_pos.xz*0.011));
        float grain = terrainNoise(v_pos.xz*0.046);
        float meadow = smoothstep(0.18,0.89,patchNoise*0.84+grain*0.16+v_pos.y*0.001);
        vec3 soil = mix(vec3(0.20,0.365,0.217),vec3(0.67,0.68,0.315),meadow);
        soil = mix(vec3(0.22,0.445,0.25),soil,smoothstep(9.0,95.0,bank+grain*19.0));
        float crag = smoothstep(0.012,0.083,1.0-n.y+0.022*(grain-0.5));
        soil = mix(soil,vec3(0.45,0.437,0.394)+0.14*patchNoise,crag);
        soil = mix(vec3(0.77,0.664,0.48),soil,smoothstep(4.0,18.0,bank+5.0*grain));
        soil = mix(vec3(0.65,0.50,0.319)+0.12*grain,soil,smoothstep(0.06,0.94,land.b+0.26*(grain-0.5)));
        soil = mix(vec3(0.58,0.479,0.36),soil,plazaFlat);
        soil *= (0.82+0.23*mh+0.12*grain) * land.g;
        if (camDist < 480.0) {
          vec2 turf = v_pos.xz * mat2(0.87,-0.5,0.5,0.87);
          float blades = terrainNoise(turf*vec2(1.85,0.58)+grain*4.0);
          soil *= 1.0+(blades-0.5)*0.23*(1.0-smoothstep(95.0,480.0,camDist));
        }
        vec3 col = soil * (lightSurf*0.74+vec3(0.14,0.155,0.13));
        float g = 0.0;
        if (u_grid > 0.5) {
          g = max(gridLine(v_pos.xz,20.0)*0.15,gridLine(v_pos.xz,80.0)*0.34)*insideMask;
          col += vec3(0.75,0.90,0.95)*g;
        }
        if (bank < 3.0) {
          // The fourth map channel holds the downstream angle. Two sliding
          // samples fade through each other before bends can stretch a ripple.
          float angle = (land.a-0.5)*6.2831853;
          vec2 current = vec2(sin(angle),cos(angle));
          float shore = bank + (grain-0.5)*2.7;
          float depth = smoothstep(0.0,38.0,-shore + (patchNoise-0.5)*8.0);
          float detail = 1.0-smoothstep(290.0,1150.0,camDist);
          vec3 water = mix(vec3(0.265,0.468,0.409),vec3(0.092,0.303,0.359),depth);
          float glancing = pow(1.0-clamp(normalize(u_camPos-v_pos).y,0.0,1.0),3.0);
          water = mix(water,vec3(0.45,0.59,0.62),0.35*glancing);
          water += (patchNoise-0.5)*0.07 + (grain-0.5)*0.023;
          if (detail > 0.0) {
            vec2 uv = v_pos.xz + vec2(5.0*grain,7.0*patchNoise);
            vec2 drift = current * (10.0+12.0*depth);
            float a = fract(u_time*0.32);
            float b = fract(a+0.5);
            vec2 uvA = uv - drift*(a-0.5);
            vec2 uvB = uv - drift*(b-0.5) + vec2(43.8,15.7);
            float blend = smoothstep(0.0,0.5,abs(a-0.5));
            float broad = mix(terrainNoise(uvA*0.103),terrainNoise(uvB*0.103),blend);
            vec2 scale = vec2(0.19,0.305);
            float fine = mix(terrainNoise(uvA*scale),terrainNoise(uvB*scale),blend);
            float ripple = (broad-0.5)*0.088 + (fine-0.5)*0.106;
            water += vec3(0.72,0.94,1.0)*ripple*detail*(0.5+0.5*depth);
          }
          // Blend wet sediment into the shallows.
          water = mix(water,vec3(0.33,0.365,0.262),0.56*smoothstep(-6.0,0.0,shore));
          water *= land.g;
          col = mix(water,col,smoothstep(-0.6,0.9,shore));
        }

        // Terrain-wrapped Population Heatmap (gated cleanly to inner diorama bounds)
        if (u_showHeatmap > 0.5 && outDist < 28.0) {
          vec4 hm = texture(u_heatmapTex, clamp(v_pos.xz / u_dims, 0.0, 1.0));
          hm.a *= insideMask;
          vec3 hmLit = hm.rgb * (vec3(0.62, 0.64, 0.72) + vec3(1.04, 0.90, 0.74) * (0.48 * diffSurf));
          col = mix(col, hmLit, hm.a * 0.56) + hm.rgb * hm.a * 0.08;
          col += vec3(0.52, 0.72, 0.82) * g * 0.45;
        }

        // Terrain-wrapped Hotspot Basin Glows & Soft City Territory Borders (gated inside diorama bounds)
        if (outDist < 28.0) {
          float basinScale = mix(1.0, 0.22, u_showHeatmap) * insideMask;
          for (int i = 0; i < 6; i++) {
            if (i >= u_spotCount) break;
            float dist = length(v_pos.xz - u_spots[i].xy);
            float dBasin = dist / max(1.0, u_spots[i].z);
            if (dBasin < 1.0) {
              col += u_basinCol * pow(1.0 - dBasin, 2.2) * u_spots[i].w * basinScale;
            }
            float dBord = dist / max(1.0, u_spots[i].z * 1.14);
            if (dBord < 1.0 && dBord > 0.55) {
              float r0 = 0.877;
              float edgeFade = 1.0 - smoothstep(0.93, 1.0, dBord);
              float softCore = exp(-pow((dBord - r0) / 0.018, 2.0)) * 0.09;
              float mainBand = exp(-pow((dBord - r0) / 0.042, 2.0)) * 0.17;
              float mistHalo = exp(-pow((dBord - r0) / 0.095, 2.0)) * 0.08;
              float innerWash = smoothstep(0.60, r0, dBord) * (1.0 - smoothstep(r0, r0 + 0.06, dBord)) * 0.035;
              float bAlpha = clamp((softCore + mainBand + mistHalo + innerWash) * edgeFade, 0.0, 1.0) * 0.55 * insideMask;
              vec3 bCol = mix(u_borderCol, vec3(1.0), softCore * 0.15);
              col = mix(col, bCol, bAlpha);
            }
          }
        }

        col = mix(col, fogSkyCol, fogAmt);
        fragColor = vec4(col, 1.0);
      } else {
        float depthGrad = clamp((v_pos.y + 68.0) / 130.0, 0.0, 1.0);
        vec3 wallCol = mix(vec3(0.024, 0.034, 0.072), vec3(0.082, 0.114, 0.186), depthGrad * 0.82);
        wallCol *= (vec3(0.42, 0.46, 0.56) + vec3(1.04, 0.86, 0.66) * (0.64 * diff));
        wallCol = mix(wallCol, fogSkyCol, fogAmt);
        fragColor = vec4(wallCol, 1.0);
      }
    }
  `;

  const TERRAIN_SAMPLE_GLSL = `
    uniform sampler2D u_heightTex;
    uniform vec2 u_dims;
    uniform vec2 u_hGrid;
    uniform vec2 u_hRange;

    float fetchH(ivec2 ij) {
      ivec2 c = clamp(ij, ivec2(0), ivec2(u_hGrid) - 1);
      vec4 t = texelFetch(u_heightTex, c, 0);
      float hi = floor(t.r * 255.0 + 0.5);
      float lo = floor(t.g * 255.0 + 0.5);
      float norm = (hi * 256.0 + lo) / 65535.0;
      return mix(u_hRange.x, u_hRange.y, norm);
    }

    float sampleTerrainY(vec2 xz) {
      vec2 uv = clamp(xz / u_dims, vec2(0.0), vec2(1.0)) * (u_hGrid - vec2(1.0));
      ivec2 i0 = ivec2(floor(uv));
      i0 = clamp(i0, ivec2(0), ivec2(u_hGrid) - 2);
      vec2 f = uv - vec2(i0);
      float h00 = fetchH(i0);
      float h10 = fetchH(i0 + ivec2(1, 0));
      float h01 = fetchH(i0 + ivec2(0, 1));
      float h11 = fetchH(i0 + ivec2(1, 1));
      // Exact match of the rendered plate triangulation (a,c,b / b,c,d split along the b-c diagonal)
      if (f.x + f.y <= 1.0) {
        return h00 + f.x * (h10 - h00) + f.y * (h01 - h00);
      }
      return h11 + (1.0 - f.x) * (h01 - h11) + (1.0 - f.y) * (h10 - h11);
    }
  `;

  // ---- Pass 2: Ground Decals (Basin Pools, Shadows, Pedestal Rings, FX Shockwaves) ----
  const GROUND_VS = `#version 300 es
    in vec3 a_pos;
    in vec2 a_local;
    in vec3 a_color;
    in float a_alpha;
    in float a_kind;

    uniform mat4 u_vp;
    ${TERRAIN_SAMPLE_GLSL}

    out vec2 v_local;
    out vec3 v_color;
    out float v_alpha;
    out float v_kind;

    void main() {
      float gy = sampleTerrainY(a_pos.xz);
      float lift = a_kind >= 10.0 ? 1.05 : 0.35;
      gl_Position = u_vp * vec4(a_pos.x, gy + a_pos.y + lift, a_pos.z, 1.0);
      v_local = a_local;
      v_color = a_color;
      v_alpha = a_alpha;
      v_kind = a_kind;
    }
  `;

  const GROUND_FS = `#version 300 es
    precision highp float;

    in vec2 v_local;
    in vec3 v_color;
    in float v_alpha;
    in float v_kind;

    out vec4 fragColor;

    void main() {
      if (v_kind >= 100.0) {
        float ratio = v_kind - 100.0;
        float d = length(vec2(max(0.0, abs(v_local.x) - ratio), v_local.y));
        if (d > 1.0) discard;
        float fw = max(fwidth(d), 0.02);
        float pill = 1.0 - smoothstep(0.86 - fw, 0.86 + fw, d);
        float softGlow = exp(-pow(max(0.0, d - 0.84) / 0.14, 2.0)) * 0.10 * (1.0 - smoothstep(0.92, 1.0, d));
        float rim = 1.0 - smoothstep(0.055, 0.095 + fw, abs(d - 0.79));
        float a = (pill * 0.34 + rim * 0.64 + softGlow) * v_alpha;
        if (a < 0.004) discard;
        vec3 col = mix(v_color, vec3(1.0), pill * (1.0 - d * 0.65) * 0.14);
        fragColor = vec4(col, a);
        return;
      }
      if (v_kind >= 10.0) {
        float ratio = v_kind - 10.0;
        float d = length(vec2(max(0.0, abs(v_local.x) - ratio), v_local.y));
        if (d > 1.0) discard;
        float a = exp(-d * d * 5.0) * (1.0 - smoothstep(0.78, 1.0, d)) * v_alpha;
        if (a < 0.004) discard;
        fragColor = vec4(v_color, a);
        return;
      }
      if (v_kind >= 3.5) {
        float d = length(v_local);
        if (d > 1.0) discard;
        float r0 = 0.877;
        float edgeFade = 1.0 - smoothstep(0.93, 1.0, d);
        float softCore = exp(-pow((d - r0) / 0.018, 2.0)) * 0.09;
        float mainBand = exp(-pow((d - r0) / 0.042, 2.0)) * 0.17;
        float mistHalo = exp(-pow((d - r0) / 0.095, 2.0)) * 0.08;
        float innerWash = smoothstep(0.60, r0, d) * (1.0 - smoothstep(r0, r0 + 0.06, d)) * 0.035;
        float alpha = clamp((softCore + mainBand + mistHalo + innerWash) * edgeFade, 0.0, 1.0) * v_alpha;
        if (alpha < 0.004) discard;
        vec3 col = mix(v_color, vec3(1.0), softCore * 0.15);
        fragColor = vec4(col, alpha);
        return;
      }

      float d = length(v_local);
      if (d > 1.0) discard;

      if (v_kind < 0.5) {
        // Soft radial splat (basin glow / heatmap)
        float falloff = pow(1.0 - d, 2.2);
        fragColor = vec4(v_color, falloff * v_alpha);
        return;
      }
      if (v_kind < 1.5) {
        // Ground contact shadow beneath figurine feet
        float sh = smoothstep(1.0, 0.15, d);
        fragColor = vec4(v_color, sh * sh * v_alpha);
        return;
      }
      if (v_kind < 2.5) {
        // Pedestal ring on base plate (wealth / plague / hero beacon)
        float ring = exp(-pow((d - 0.80) / 0.09, 2.0));
        fragColor = vec4(v_color, ring * v_alpha);
        return;
      }
      // Expanding FX shockwave ring on plate
      float wave = exp(-pow((d - 0.85) / 0.08, 2.0));
      fragColor = vec4(v_color, wave * v_alpha);
    }
  `;

  // ---- Pass 2b: Terrain-Conforming Floor-Painted City Name & Flag Plaques ----
  const SIGN_VS = `#version 300 es
    layout(location = 0) in vec2 a_uv;

    uniform mat4 u_vp;
    uniform vec2 u_center;
    uniform vec2 u_halfSize;
    uniform vec2 u_rot; // cos(facing), sin(facing)
    ${TERRAIN_SAMPLE_GLSL}

    out vec2 v_uv;

    void main() {
      float lx = (a_uv.x - 0.5) * 2.0 * u_halfSize.x;
      float lz = (a_uv.y - 0.5) * 2.0 * u_halfSize.y;
      float wx = u_center.x + lx * u_rot.x + lz * u_rot.y;
      float wz = u_center.y - lx * u_rot.y + lz * u_rot.x;
      float gy = sampleTerrainY(vec2(wx, wz));
      gl_Position = u_vp * vec4(wx, gy + 0.95, wz, 1.0);
      v_uv = a_uv;
    }
  `;

  const SIGN_FS = `#version 300 es
    precision highp float;

    uniform sampler2D u_signTex;

    in vec2 v_uv;

    out vec4 fragColor;

    void main() {
      vec4 tex = texture(u_signTex, v_uv);
      if (tex.a < 0.01) discard;
      fragColor = tex;
    }
  `;

  // ---- Pass 3: 3D Lines (Surface Grid, Trails, Parabolic Family Arcs) ----
  const LINE_VS = `#version 300 es
    in vec3 a_pos;
    in vec4 a_col;

    uniform mat4 u_vp;

    out vec4 v_col;

    void main() {
      gl_Position = u_vp * vec4(a_pos, 1.0);
      v_col = a_col;
    }
  `;

  const LINE_FS = `#version 300 es
    precision mediump float;
    in vec4 v_col;
    out vec4 fragColor;
    void main() {
      fragColor = v_col;
    }
  `;

  const WALK_ANIM_GLSL = `
    void rotYZ(inout vec3 p, inout vec3 n, float pivY, float pivZ, float theta) {
      if (abs(theta) <= 0.0001) return;
      float ct = cos(theta);
      float st = sin(theta);
      float dy = p.y - pivY;
      float dz = p.z - pivZ;
      p.y = pivY + dy * ct + dz * st;
      p.z = pivZ + dz * ct - dy * st;
      float ny = n.y;
      float nz = n.z;
      n.y = ny * ct + nz * st;
      n.z = nz * ct - ny * st;
    }

    void applyWalkPoseIso(inout vec3 pIso, inout vec3 nIso, float rawPart, vec2 walk, float r, float h, out float matPart) {
      float limbId = floor((rawPart + 0.5) / 10.0);
      matPart = rawPart - limbId * 10.0;
      float amp = walk.y;
      if (amp < -0.001) {
        float fAmp = clamp(-amp, 0.0, 1.0);
        float fPhase = walk.x;
        float sMain = sin(fPhase);
        float atkWindow = smoothstep(-0.15, 0.25, sMain);
        float jab = pow(max(0.0, sin(fPhase * 2.0)), 2.0) * atkWindow * fAmp;
        float cross = pow(max(0.0, -sin(fPhase * 2.0)), 1.8) * atkWindow * fAmp;
        float recoil = pow(max(0.0, -sMain), 1.6) * fAmp;

        if (limbId > 0.5 && limbId < 2.5) {
          // Athletic split boxing stance (left lead leg forward, right rear leg planted back)
          bool isLead = limbId < 1.5;
          float hipY = 0.41 * h;
          float kneeY = 0.215 * h;
          float ankleY = 0.055 * h;
          float shift = sin(fPhase) * 0.08 * fAmp;
          float hipTheta = (isLead ? (0.26 * fAmp + shift) : (-0.28 * fAmp + cross * 0.14 - shift));
          float kneeBend = (isLead ? -0.32 : -0.30) * fAmp - cross * (isLead ? 0.06 : 0.0);
          float ankleBend = -hipTheta * 0.35 - kneeBend * 0.32;
          float wAnkle = smoothstep(ankleY + 0.025 * h, ankleY - 0.015 * h, pIso.y);
          rotYZ(pIso, nIso, ankleY, 0.0, ankleBend * wAnkle);
          float wKnee = 1.0 - smoothstep(kneeY - 0.035 * h, kneeY + 0.025 * h, pIso.y);
          rotYZ(pIso, nIso, kneeY, 0.0, kneeBend * wKnee);
          float wHip = smoothstep(hipY + 0.03 * h, hipY - 0.03 * h, pIso.y);
          rotYZ(pIso, nIso, hipY, 0.0, hipTheta * wHip);
        } else if (limbId > 2.5 && limbId < 4.5) {
          // High boxing guard + alternating straight Left Jab & Right Cross
          bool isLeft = limbId < 3.5;
          float punch = isLeft ? jab : cross;
          float shY = 0.625 * h;
          float elbY = 0.495 * h;
          float guardElb = (isLeft ? 1.62 : 1.72) * fAmp + 0.16 * recoil;
          float punchElb = (isLeft ? 0.12 : 0.10) * fAmp;
          float elbBend = mix(guardElb, punchElb, clamp(punch, 0.0, 1.0));
          float wElb = 1.0 - smoothstep(elbY - 0.025 * h, elbY + 0.025 * h, pIso.y);
          rotYZ(pIso, nIso, elbY, 0.015 * r, elbBend * wElb);

          float guardSh = (isLeft ? 0.88 : 0.68) * fAmp + 0.16 * recoil;
          float punchSh = (isLeft ? 1.62 : 1.68) * fAmp;
          float shTheta = mix(guardSh, punchSh, clamp(punch, 0.0, 1.0));
          float wSh = smoothstep(shY + 0.05 * h, shY - 0.05 * h, pIso.y);
          rotYZ(pIso, nIso, shY, 0.0, shTheta * wSh);

          // Converge guard & punching fists smoothly toward opponent centerline (zero shoulder tear)
          float reachT = clamp(pIso.z / (0.24 * h), 0.0, 1.0);
          pIso.x *= mix(1.0, isLeft ? 0.46 : 0.40, reachT * fAmp);
          pIso.z += (isLeft ? 0.07 : 0.10) * h * punch * reachT;
        } else if (limbId < 0.5 && (matPart < 0.5 || matPart == 6.0) && pIso.y < 0.38 * h) {
          // Split-stance dress hem adjustment
          float hemW = 1.0 - pIso.y / (0.38 * h);
          float sideSign = (pIso.x < 0.0) ? 1.0 : -1.0;
          pIso.z += 0.055 * h * fAmp * hemW * hemW * sideSign;
        }

        // Bladed boxing stance twist + kinetic cross torque (head stays locked on opponent)
        float twistMask = (limbId < 0.5)
          ? smoothstep(0.42 * h, 0.66 * h, pIso.y) * (1.0 - smoothstep(0.70 * h, 0.80 * h, pIso.y))
          : (limbId > 2.5 ? 0.92 : 0.0);
        float yawT = (-0.34 * fAmp - 0.20 * jab + 0.88 * cross - 0.24 * recoil) * twistMask;
        if (abs(yawT) > 0.0001) {
          float cw = cos(yawT);
          float sw = sin(yawT);
          float tx = pIso.x;
          float tz = pIso.z;
          pIso.x = tx * cw - tz * sw;
          pIso.z = tx * sw + tz * cw;
          float nx = nIso.x;
          float nz = nIso.z;
          nIso.x = nx * cw - nz * sw;
          nIso.z = nx * sw + nz * cw;
        }

        // Crouched athletic center of gravity + defensive slip/recoil (zero head-butting)
        float stanceDrop = (0.032 - 0.008 * sin(fPhase * 2.0)) * h * fAmp;
        pIso.y -= stanceDrop;
        if (limbId > 0.5 && limbId < 2.5) {
          pIso.y = max(0.0, pIso.y);
        }
        float upperW = max(0.0, pIso.y - 0.45 * h);
        pIso.z += upperW * (0.055 * (jab * 0.5 + cross) - 0.20 * recoil);
        pIso.x += max(0.0, pIso.y - 0.66 * h) * 0.14 * recoil;
        return;
      }
      if (amp <= 0.001) return;

      float phase = walk.x;
      float s = sin(phase);
      float c = cos(phase);

      // True 2-joint isotropic human locomotion (zero non-uniform aspect shear)
      if (limbId > 0.5 && limbId < 2.5) {
        // 1 = Left leg, 2 = Right leg: straight weight-bearing stance, backward knee flexion during swing
        float legPhase = (limbId < 1.5) ? phase : (phase + 3.14159265);
        float hipY = 0.41 * h;
        float kneeY = 0.215 * h;
        float ankleY = 0.055 * h;
        float hipTheta = sin(legPhase) * 0.42 * amp;
        // Swing phase is cos(legPhase) > 0; knee flexes smoothly right after toe-off, peaks before mid-swing, extends before heel strike
        float swingKnee = max(0.0, cos(legPhase + 0.35));
        float kneeBend = -pow(swingKnee, 1.35) * 0.60 * amp;
        // Subtle ankle compensation keeps boot sole level at contact and prevents toe-stubbing during swing/toe-off
        float ankleBend = -hipTheta * 0.32 - kneeBend * 0.28;
        float wAnkle = smoothstep(ankleY + 0.025 * h, ankleY - 0.015 * h, pIso.y);
        rotYZ(pIso, nIso, ankleY, 0.0, ankleBend * wAnkle);

        float wKnee = 1.0 - smoothstep(kneeY - 0.035 * h, kneeY + 0.025 * h, pIso.y);
        rotYZ(pIso, nIso, kneeY, 0.0, kneeBend * wKnee);

        float wHip = smoothstep(hipY + 0.03 * h, hipY - 0.03 * h, pIso.y);
        rotYZ(pIso, nIso, hipY, 0.0, hipTheta * wHip);
      } else if (limbId > 2.5 && limbId < 4.5) {
        // 3 = Left arm, 4 = Right arm (contraphasic to same-side leg)
        float armPhase = (limbId < 3.5) ? (phase + 3.14159265) : phase;
        float shY = 0.625 * h;
        float elbY = 0.495 * h;
        float elbBend = (0.14 + max(0.0, sin(armPhase)) * 0.30) * amp;
        float wElb = 1.0 - smoothstep(elbY - 0.025 * h, elbY + 0.025 * h, pIso.y);
        rotYZ(pIso, nIso, elbY, 0.015 * r, elbBend * wElb);

        float armTheta = sin(armPhase) * 0.32 * amp;
        float wSh = smoothstep(shY + 0.05 * h, shY - 0.05 * h, pIso.y);
        rotYZ(pIso, nIso, shY, 0.0, armTheta * wSh);
      } else if (limbId < 0.5 && (matPart < 0.5 || matPart == 6.0) && pIso.y < 0.38 * h) {
        // Flowing female skirt hem stride sway synced to underlying legs
        float hemW = 1.0 - pIso.y / (0.38 * h);
        float sideSign = (pIso.x < 0.0) ? 1.0 : -1.0;
        pIso.z += s * 0.09 * h * amp * hemW * hemW * sideSign;
      }

      // Upper-torso & shoulder counter-twist around vertical Y
      float twistMask = (limbId < 0.5)
        ? smoothstep(0.42 * h, 0.66 * h, pIso.y) * (1.0 - smoothstep(0.70 * h, 0.80 * h, pIso.y))
        : (limbId > 2.5 ? 0.85 : 0.0);
      float yawT = s * 0.095 * amp * twistMask;
      if (abs(yawT) > 0.0001) {
        float cw = cos(yawT);
        float sw = sin(yawT);
        float tx = pIso.x;
        float tz = pIso.z;
        pIso.x = tx * cw - tz * sw;
        pIso.z = tx * sw + tz * cw;
        float nx = nIso.x;
        float nz = nIso.z;
        nIso.x = nx * cw - nz * sw;
        nIso.z = nx * sw + nz * cw;
      }

      // Inverted-pendulum vertical bob: grounded at mid-stance (cos=1 -> 0), drops cleanly at double-support contact (cos=-1 -> -0.034*h)
      pIso.y += (cos(2.0 * phase) - 1.0) * 0.017 * h * amp;
      if (limbId > 0.5 && limbId < 2.5) {
        pIso.y = max(0.0, pIso.y);
      }
      // Subtle lateral weight transfer OVER the supporting stance leg & gentle forward lean
      pIso.x += c * 0.011 * h * amp * smoothstep(0.14 * h, 0.56 * h, pIso.y);
      pIso.z += max(0.0, pIso.y - 0.42 * h) * 0.048 * amp;
    }
  `;

  // ---- Per-person body variety, age morphology, hair styles, idle breathing & social poses ----
  // a_iLook = (seed, elder 0..1, child 0..1, flag: 0 = neutral prop, 1 = male, 2 = female)
  // a_iPose = (headYaw rad, talk 0..1, armMode: 0 none / +-1 hold hands / 2 embrace, attentive listener 0..1)
  const BODY_LOOK_GLSL = `
    float lookHash(float s, float k) {
      return fract(sin(s * 91.345 + k * 47.713) * 43758.5453);
    }

    bool wearsDress(vec4 look) {
      return look.w > 1.5;
    }

    // Both detail levels and shadows use the same outfit and leg silhouette.
    bool applyOutfit(inout vec3 p, vec3 model, float part, vec4 look, float r, float h) {
      bool dress = wearsDress(look);
      if (part == 6.0 && !dress) p = vec3(0.0, 0.41*h, 0.0);
      if (!dress || (part != 12.0 && part != 22.0)) return false;
      float center = (part == 12.0 ? -0.19 : 0.19) * r;
      float width = mix(0.56, 0.76, smoothstep(0.04, 0.16, model.y));
      p.x = center + (p.x - center) * width;
      p.z *= width;
      return true;
    }

    float hairMask(float rawPart, vec3 m, vec4 look) {
      if (look.w < 0.5) return 0.0;
      if (rawPart == 5.0) return 1.0;
      float limbId = floor((rawPart + 0.5) / 10.0);
      float matPart = rawPart - limbId * 10.0;
      if (limbId > 0.5 || matPart < 1.5 || matPart > 2.5) return 0.0;
      if (m.y > 0.78) return 1.0;
      if (look.w > 1.5 && m.y > 0.54 && m.z < -0.10) return 1.0;
      return 0.0;
    }

    void applyIdleSocialPose(inout vec3 pIso, inout vec3 nIso, float rawPart, float r, float h, vec2 walk, vec4 look, vec4 pose, float time) {
      if (look.w < 0.5 || walk.y < -0.001) return;
      float limbId = floor((rawPart + 0.5) / 10.0);
      float seed = look.x;
      float phase = seed * 37.0;
      float stillW = 1.0 - smoothstep(0.04, 0.30, walk.y);

      // Breathing & slow weight shift while standing
      float breath = sin(time * 1.55 + phase);
      float chestMask = smoothstep(0.36 * h, 0.58 * h, pIso.y) * (1.0 - smoothstep(0.72 * h, 0.84 * h, pIso.y));
      if (limbId < 0.5) {
        pIso.x *= 1.0 + 0.016 * breath * chestMask * stillW;
        pIso.z *= 1.0 + 0.010 * breath * chestMask * stillW;
      }
      pIso.y += 0.004 * h * breath * smoothstep(0.50 * h, 0.75 * h, pIso.y) * stillW;
      float sway = sin(time * 0.62 + phase * 1.7);
      pIso.x += sway * 0.016 * h * smoothstep(0.20 * h, 0.80 * h, pIso.y) * stillW;

      // Head turns toward conversation partner / companion, with listener & speaker nods
      float headW = (limbId < 0.5) ? smoothstep(0.70 * h, 0.78 * h, pIso.y) : 0.0;
      float yaw = pose.x * headW;
      if (abs(yaw) > 0.0001) {
        float cw = cos(yaw);
        float sw = sin(yaw);
        float tx = pIso.x;
        float tz = pIso.z - 0.02 * r;
        pIso.x = tx * cw + tz * sw;
        pIso.z = -tx * sw + tz * cw + 0.02 * r;
        float nx = nIso.x;
        float nz = nIso.z;
        nIso.x = nx * cw + nz * sw;
        nIso.z = -nx * sw + nz * cw;
      }
      float nod = (pose.y * 0.5 * (0.5 + 0.5 * sin(time * 4.4 + phase)) + max(0.0, pose.w) * (0.5 + 0.5 * sin(time * 2.1 + phase * 0.7))) * 0.07 * (0.4 + 0.6 * stillW);
      if (nod > 0.0001 && headW > 0.0) {
        rotYZ(pIso, nIso, 0.74 * h, 0.0, -nod * headW);
      }

      // Speaking gestures, hand-holding couples & parent embraces
      if (limbId > 2.5 && limbId < 4.5) {
        bool isLeft = limbId < 3.5;
        float side = isLeft ? -1.0 : 1.0;
        float shY = 0.625 * h;
        float elbY = 0.495 * h;
        float wElb = 1.0 - smoothstep(elbY - 0.025 * h, elbY + 0.025 * h, pIso.y);
        float wSh = smoothstep(shY + 0.05 * h, shY - 0.05 * h, pIso.y);
        float gW = clamp(pose.y, 0.0, 1.0) * stillW;
        float gAmt = lookHash(seed, isLeft ? 8.0 : 9.0);
        float gest = (0.5 + 0.5 * sin(time * 3.1 + phase + (isLeft ? 1.9 : 0.0))) * gW * (0.25 + 0.75 * gAmt);
        float elbT = gest * 1.05;
        float shT = gest * 0.62 + gW * 0.10;

        float mode = pose.z;
        float holdSide = (mode > 0.5 && mode < 1.5) ? 1.0 : ((mode < -0.5) ? -1.0 : 0.0);
        float reach = smoothstep(0.64 * h, 0.38 * h, pIso.y);
        bool holdThis = (holdSide > 0.5 && side > 0.5) || (holdSide < -0.5 && side < -0.5);
        if (holdThis) {
          elbT = max(elbT, 0.34);
          shT = max(shT, 0.20);
        }
        if (mode > 1.5) {
          elbT = max(elbT, 0.82);
          shT = max(shT, 1.05);
        }
        rotYZ(pIso, nIso, elbY, 0.015 * r, elbT * wElb);
        rotYZ(pIso, nIso, shY, 0.0, shT * wSh);
        if (holdThis) {
          pIso.x += side * 0.46 * r * reach;
          pIso.z += 0.04 * h * reach;
        }
        if (mode > 1.5) {
          pIso.x -= side * 0.30 * r * reach;
        }
      }
    }

    void applyBodyLook(inout vec3 pIso, float rawPart, float r, float h, vec4 look, vec3 m) {
      if (look.w < 0.5) return;
      float limbId = floor((rawPart + 0.5) / 10.0);
      float seed = look.x;
      float elder = look.y;
      float child = look.z;
      bool female = look.w > 1.5;

      float build = (lookHash(seed, 1.0) - 0.5) * 0.46 * (1.0 - 0.6 * child);
      float shoulder = (lookHash(seed, 2.0) - 0.5) * 0.34 * (1.0 - 0.7 * child);
      float headS = (lookHash(seed, 3.0) - 0.5) * 0.16 + child * 0.40;
      float legFrac = 0.41 + (lookHash(seed, 4.0) - 0.5) * 0.13 - child * 0.12 - elder * 0.015;
      float belly = smoothstep(0.50, 1.0, lookHash(seed, 7.0)) * 0.34 * (1.0 - child) * (0.7 + 0.5 * elder);
      float stoop = clamp(elder * (0.55 + 0.45 * lookHash(seed, 5.0)), 0.0, 1.0);
      float hairRoll = lookHash(seed, 6.0);

      // Keep the hairline anchored while varying the height and sweep.
      if (hairMask(rawPart, m, look) > 0.5) {
        float crown = smoothstep(0.92, 1.025, m.y);
        if (!female) {
          float sweep = hairRoll < 0.33 ? 0.0 : (hairRoll < 0.68 ? -1.0 : 1.0);
          pIso.x += r * crown * sweep * 0.032;
          pIso.y += h * crown * (0.006 * abs(sweep) + sweep * m.x * 0.027);
        } else if (rawPart == 5.0) {
          pIso.y -= h * 0.055 * (1.0-smoothstep(0.71,0.90,m.y)) * hairRoll;
        }
      }

      // Head size (children carry proportionally larger heads)
      float headW = (limbId < 0.5) ? smoothstep(0.70, 0.78, m.y) : 0.0;
      if (headW > 0.0) {
        vec3 pivot = vec3(0.0, 0.74 * h, 0.02 * r);
        float hs = 1.0 + headS * headW;
        pIso = pivot + (pIso - pivot) * hs;
      }

      // Leg-to-torso proportion (total height preserved)
      float t = pIso.y / h;
      float tm = (t < 0.41) ? t * (legFrac / 0.41) : legFrac + (t - 0.41) * ((1.0 - legFrac) / 0.59);
      pIso.y = tm * h;

      // Build, belly & shoulder width (head excluded)
      float shW = (limbId > 2.5) ? (0.35 + 0.65 * smoothstep(0.38 * h, 0.62 * h, pIso.y)) : smoothstep(0.42 * h, 0.62 * h, pIso.y) * (1.0 - smoothstep(0.70 * h, 0.78 * h, pIso.y));
      float bellyW = (limbId < 0.5) ? smoothstep(0.20 * h, 0.34 * h, pIso.y) * (1.0 - smoothstep(0.44 * h, 0.58 * h, pIso.y)) : 0.0;
      pIso.x *= (1.0 + build * (1.0 - headW)) * (1.0 + shoulder * shW) * (1.0 + belly * bellyW);
      pIso.z *= (1.0 + build * 0.8 * (1.0 - headW)) * (1.0 + belly * 1.25 * bellyW);

      // Keep the swing outside the flared skirt. Use rest height so the
      // cuff and hand travel together even as the elbow bends.
      if (limbId > 2.5 && limbId < 4.5 && wearsDress(look)) {
        float side = limbId < 3.5 ? -1.0 : 1.0;
        float reach = 1.0 - smoothstep(0.40, 0.64, m.y);
        float clearance = 0.224 + 0.55 * belly - 0.17 * shoulder;
        pIso.x += side * reach * clearance * r * (1.0 + build);
      }

      // Elder stoop: forward-pitched spine, drooped head, slightly flexed stance
      if (stoop > 0.001) {
        float up = smoothstep(0.30 * h, 0.86 * h, pIso.y);
        pIso.z += up * up * stoop * 0.12 * h + headW * stoop * 0.025 * h;
        pIso.y *= 1.0 - stoop * 0.035;
      }
    }
  `;

  // ---- Pass 4: Hardware-Instanced 3D Multi-Part Sculpted Figurines ----
  const FIG_VS = `#version 300 es
    layout(location = 0) in vec3 a_pos;
    layout(location = 1) in vec3 a_nrm;
    layout(location = 2) in float a_part;

    layout(location = 3) in vec4 a_iPos;   // x, z, radius, height
    layout(location = 4) in vec4 a_iColor; // r, g, b, health
    layout(location = 5) in vec4 a_iMeta;  // yOffset, selectedOrSoulFlag, facing, infectedOrNegGhostAlpha
    layout(location = 6) in vec2 a_iWalk;  // walkPhase, walkAmp
    layout(location = 7) in vec4 a_iLook;  // seed, elder, child, flag (0 prop / 1 male / 2 female)
    layout(location = 8) in vec4 a_iPose;  // headYaw, talk, armMode, attentive

    uniform mat4 u_vp;
    uniform float u_time;

    out vec3 v_worldPos;
    out vec3 v_nrm;
    out vec3 v_color;
    out float v_health;
    out float v_sel;
    out float v_inf;
    out float v_partY;
    flat out float v_part;
    flat out float v_look;
    flat out float v_seed;
    flat out float v_elder;
    out vec3 v_local;
    flat out float v_hair;

    ${WALK_ANIM_GLSL}
    ${BODY_LOOK_GLSL}

    void main() {
      float r = a_iPos.z;
      float h = a_iPos.w;
      vec3 pIso = vec3(a_pos.x * r, a_pos.y * h, a_pos.z * r);
      vec3 nIso = normalize(vec3(a_nrm.x / max(1.0, r), a_nrm.y / max(1.0, h), a_nrm.z / max(1.0, r)));
      float matPart = a_part;
      bool bareLeg = applyOutfit(pIso, a_pos, a_part, a_iLook, r, h);
      applyWalkPoseIso(pIso, nIso, a_part, a_iWalk, r, h, matPart);
      // Negative attention encodes injury during movement.
      if (a_iPose.w < 0.0 && a_iWalk.y > 0.0) {
        float limp = -a_iPose.w * max(0.0, sin(a_iWalk.x)) * min(1.0, a_iWalk.y);
        pIso.y -= limp * h * 0.054 * smoothstep(0.04, 0.38, a_pos.y);
      }
      if (bareLeg) matPart = 1.0;
      applyIdleSocialPose(pIso, nIso, a_part, r, h, a_iWalk, a_iLook, a_iPose, u_time);
      applyBodyLook(pIso, a_part, r, h, a_iLook, a_pos);

      // Rotate around vertical Y axis by citizen walking direction
      float ang = a_iMeta.z;
      float ca = cos(ang);
      float sa = sin(ang);
      vec3 rotPos = vec3(
        pIso.x * ca + pIso.z * sa,
        pIso.y,
        -pIso.x * sa + pIso.z * ca
      );
      vec3 rotNrm = normalize(vec3(
        nIso.x * ca + nIso.z * sa,
        nIso.y,
        -nIso.x * sa + nIso.z * ca
      ));

      vec3 worldPos = vec3(a_iPos.x + rotPos.x, a_iMeta.x + rotPos.y, a_iPos.y + rotPos.z);

      gl_Position = u_vp * vec4(worldPos, 1.0);
      v_worldPos = worldPos;
      v_nrm = rotNrm;
      v_color = a_iColor.rgb;
      v_health = a_iColor.a;
      v_sel = a_iMeta.y;
      v_inf = a_iMeta.w;
      v_partY = pIso.y / max(1.0, h);
      v_part = matPart;
      v_look = a_iLook.w;
      v_seed = a_iLook.x;
      v_elder = a_iLook.y;
      v_local = a_pos;
      v_hair = hairMask(a_part, a_pos, a_iLook);
    }
  `;

  const FIG_FS = `#version 300 es
    precision highp float;

    uniform vec3 u_camPos;

    in vec3 v_worldPos;
    in vec3 v_nrm;
    in vec3 v_color;
    in float v_health;
    in float v_sel;
    in float v_inf;
    in float v_partY;
    flat in float v_part;
    flat in float v_look;
    flat in float v_seed;
    flat in float v_elder;
    in vec3 v_local;
    flat in float v_hair;

    out vec4 fragColor;

    const vec3 SKIN_TONES[6] = vec3[6](
      vec3(0.96, 0.84, 0.74),
      vec3(0.91, 0.74, 0.60),
      vec3(0.80, 0.60, 0.44),
      vec3(0.66, 0.46, 0.32),
      vec3(0.50, 0.34, 0.24),
      vec3(0.36, 0.24, 0.17)
    );
    const vec3 HAIR_TONES[7] = vec3[7](
      vec3(0.06, 0.05, 0.05),
      vec3(0.16, 0.10, 0.07),
      vec3(0.30, 0.19, 0.11),
      vec3(0.42, 0.19, 0.10),
      vec3(0.62, 0.46, 0.24),
      vec3(0.82, 0.70, 0.46),
      vec3(0.20, 0.17, 0.15)
    );
    const vec3 TROUSER_TONES[6] = vec3[6](
      vec3(0.09, 0.12, 0.22),
      vec3(0.14, 0.15, 0.17),
      vec3(0.45, 0.40, 0.28),
      vec3(0.26, 0.18, 0.12),
      vec3(0.20, 0.24, 0.14),
      vec3(0.20, 0.28, 0.42)
    );

    float fsHash(float s, float k) {
      return fract(sin(s * 91.345 + k * 47.713) * 43758.5453);
    }

    vec3 skinTone(float s) {
      float k = fsHash(s, 11.0) * 5.999;
      int i = int(floor(k));
      int j = (i + 1 > 5) ? 5 : i + 1;
      return mix(SKIN_TONES[i], SKIN_TONES[j], fract(k));
    }

    vec3 hairTone(float s, float elder) {
      // Favor black and brown shades, retaining occasional blond hair.
      float tone = fsHash(s, 11.0);
      float blondChance = mix(0.20, 0.025, smoothstep(0.20, 0.70, tone));
      float roll = 1.0 - fsHash(s, 12.0);
      float k = roll < blondChance
        ? 4.0 + roll / blondChance
        : (roll - blondChance) / (1.0 - blondChance) * mix(3.25, 2.15, tone);
      int i = int(floor(k));
      int j = (i + 1 > 5) ? 5 : i + 1;
      vec3 c = mix(HAIR_TONES[i], HAIR_TONES[j], fract(k));
      float grey = smoothstep(0.25, 0.90, elder) * (0.55 + 0.45 * fsHash(s, 16.0));
      return mix(c, vec3(0.72, 0.72, 0.74), grey);
    }

    void main() {
      vec3 N = normalize(v_nrm);
      vec3 V = normalize(u_camPos - v_worldPos);

      vec3 baseCol = v_color;
      float matSkin = 0.0;
      float matHair = 0.0;
      if (v_look > 0.5) {
        vec3 cream = vec3(1.0,0.908,0.735);
        vec3 ink = vec3(0.119,0.079,0.096);
        if (v_part == 4.0) {
          baseCol = mix(cream, v_color, 0.14);
        } else if (v_part == 3.0) {
          baseCol = mix(ink, vec3(0.49,0.26,0.14), fsHash(v_seed,14.0));
        } else if (v_part == 2.0 || v_part == 5.0) {
          if (v_hair > 0.5) {
            baseCol = hairTone(v_seed, v_elder);
            matHair = 1.0;
          } else {
            int ti = int(floor(fsHash(v_seed, 13.0) * 5.999));
            baseCol = mix(TROUSER_TONES[ti], v_color * 0.45, 0.16);
          }
        } else if (v_part == 1.0 || v_part == 1.25) {
          baseCol = mix(skinTone(v_seed), vec3(1.0,0.65,0.46), 0.17);
          matSkin = 1.0;
          if (v_part == 1.25 && v_local.z > 0.15) {
            vec2 p = vec2(abs(v_local.x), (v_local.y - 0.845)*3.6);
            float aa = clamp(fwidth(p.y)*0.55,0.003,0.032);
            vec2 eye = p - vec2(0.158 + 0.032*fsHash(v_seed,18.0),0.0);
            float blush = length((p - vec2(0.255,-0.08))*vec2(1.0,1.65));
            baseCol = mix(baseCol,vec3(0.96,0.33,0.25),0.38*(1.0-smoothstep(0.02,0.12,blush)));
            float brow = length(vec2(eye.x*0.36,eye.y-0.087+eye.x*0.13))-0.022;
            if (v_look > 1.5) {
              brow = length(vec2(eye.x*0.19,eye.y-0.095+4.0*eye.x*eye.x))-0.013;
            }
            float pupil = length(eye*vec2(1.0,0.72))-0.036;
            if (v_look > 1.5) {
              float lash = length(vec2((eye.x-0.034)*0.46,eye.y-0.025-eye.x*0.34))-0.014;
              pupil = min(pupil-0.006,lash);
            }
            float smile = length(vec2(max(p.x-0.076,0.0),p.y+0.176-3.2*p.x*p.x))-0.012;
            float line = min(min(brow,pupil),smile);
            if (fsHash(v_seed,19.0) < 0.21 + 0.31*v_elder) {
              float rim = abs(length(eye)-0.116)-0.013;
              float bridge = max(p.x-0.064,abs(p.y-0.012)-0.011);
              line = min(line,min(rim,bridge));
            }
            baseCol = mix(ink,baseCol,smoothstep(-aa,aa,line));
            baseCol = mix(baseCol,cream,1.0-smoothstep(0.006,0.012+aa,length(eye-vec2(0.009,0.019))));
          }
        } else {
          // Knit hems and coat placket in model space.
          float y = v_local.y;
          if (y < 0.23 || (v_look < 1.5 && y > 0.395 && y < 0.423)) baseCol *= 0.78;
          if (v_local.z > 0.26 && y > 0.42 && fsHash(v_seed,17.0) < 0.62) {
            if (abs(v_local.x) < 0.029) baseCol *= 0.68;
            if (length(vec2(v_local.x, (mod(y-0.452,0.063)-0.0315)*3.6)) < 0.028) baseCol = cream;
          }
        }
      } else if (v_part == 2.0 || v_part == 3.0) {
        baseCol = mix(v_color * 0.42, vec3(0.13, 0.16, 0.23), 0.52);
      } else if (v_part > 0.5 && v_part < 1.5) {
        baseCol = mix(v_color, vec3(0.95, 0.89, 0.82), 0.52);
      }

      // Golden Hour 2-point lighting: warm low sun key + cool twilight sky fill
      vec3 L1 = normalize(vec3(0.58, 0.66, 0.46));
      vec3 L2 = normalize(vec3(-0.65, 0.42, -0.55));
      float diff1 = max(dot(N, L1), 0.0);
      float diff2 = max(dot(N, L2), 0.0);

      vec3 H = normalize(L1 + V);
      float spec = pow(max(dot(N, H), 0.0), 28.0);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.5);

      float ao = mix(0.66, 1.0, smoothstep(0.0, 0.25, v_partY));
      float vitality = 0.68 + 0.32 * v_health;

      // Skin takes soft wrap lighting with a warm subsurface terminator; hair gets a tight sheen
      float wrapL = clamp((dot(N, L1) + 0.45) / 1.45, 0.0, 1.0);
      float diffK = mix(diff1, wrapL * wrapL, matSkin);
      vec3 col = baseCol * vitality * ao * (vec3(0.46, 0.46, 0.50) + vec3(1.06, 0.88, 0.68) * (0.64 * diffK) + vec3(0.62, 0.76, 1.00) * (0.28 * diff2));
      col += baseCol * vec3(0.55, 0.16, 0.08) * (1.0 - diffK) * smoothstep(0.0, 0.35, diff1 + 0.15) * 0.22 * matSkin;
      col += vec3(1.0, 0.92, 0.80) * pow(max(dot(N, H), 0.0), 14.0) * 0.074 * matHair;
      col += vec3(1.0, 0.90, 0.72) * spec * 0.036;
      col += mix(baseCol, vec3(1.0, 0.88, 0.72), 0.36) * fresnel * 0.18;

      if (v_inf > 0.01) {
        col = mix(col, vec3(0.85, 0.32, 0.28), clamp(v_inf * 0.65, 0.0, 0.75) * (0.4 + 0.6 * fresnel));
      }

      if (v_sel > 0.5 && v_sel < 1.5) {
        col += vec3(0.22, 0.26, 0.30) + vec3(0.95, 0.98, 1.0) * fresnel * 0.85;
      }

      if (v_inf < -0.00001 || (v_sel > 1.5 && v_inf <= 0.0)) {
        float gAlpha = clamp(-v_inf, 0.0, 1.0);
        if (gAlpha < 0.002 && v_sel < 3.5) discard;
        if (v_sel > 3.5) {
          vec3 lum = baseCol * (0.64 + 0.56 * diff1 + 0.24 * diff2)
                   + mix(baseCol, vec3(1.0), 0.65) * (spec * 0.55 + fresnel * 0.68);
          fragColor = vec4(lum, 1.0);
        } else if (v_sel > 2.5) {
          vec3 joyCol = mix(baseCol, vec3(1.0, 0.92, 0.62), 0.68);
          vec3 lum = joyCol * (0.72 + 0.45 * diff1) + vec3(1.0, 0.88, 0.44) * (0.50 + 0.95 * fresnel);
          fragColor = vec4(lum, gAlpha * (0.48 + 0.52 * fresnel));
        } else if (v_sel > 1.5) {
          vec3 soulCol = mix(baseCol, vec3(0.84, 0.96, 1.0), 0.72);
          vec3 lum = soulCol * (0.65 + 0.45 * diff1) + vec3(0.90, 0.98, 1.0) * (0.45 + 0.95 * fresnel);
          fragColor = vec4(lum, gAlpha * (0.42 + 0.58 * fresnel));
        } else {
          vec3 fadeCol = mix(col, vec3(0.72, 0.78, 0.88), 0.38) + vec3(0.75, 0.88, 1.0) * fresnel * 0.30;
          fragColor = vec4(fadeCol, gAlpha);
        }
        return;
      }

      float figHaze = smoothstep(2800.0, 8600.0, length(u_camPos - v_worldPos)) * 0.28;
      col = mix(col, vec3(0.24, 0.25, 0.34), figHaze);
      fragColor = vec4(col, 1.0);
    }
  `;

  // ---- Pass 4a: Planar Projected Silhouette Shadows (Stencil-Guarded) ----
  const SHADOW_VS = `#version 300 es
    layout(location = 0) in vec3 a_pos;
    layout(location = 2) in float a_part;
    layout(location = 3) in vec4 a_iPos;
    layout(location = 5) in vec4 a_iMeta;
    layout(location = 6) in vec2 a_iWalk;
    layout(location = 7) in vec4 a_iLook;

    uniform mat4 u_vp;
    ${TERRAIN_SAMPLE_GLSL}
    ${WALK_ANIM_GLSL}
    ${BODY_LOOK_GLSL}

    out vec2 v_xz;
    out float v_h;

    void main() {
      float r = a_iPos.z;
      float h = a_iPos.w;
      vec3 pIso = vec3(a_pos.x * r, a_pos.y * h, a_pos.z * r);
      vec3 dummyNrm = vec3(0.0, 1.0, 0.0);
      float dummyMat = 0.0;
      applyOutfit(pIso, a_pos, a_part, a_iLook, r, h);
      applyWalkPoseIso(pIso, dummyNrm, a_part, a_iWalk, r, h, dummyMat);
      applyBodyLook(pIso, a_part, r, h, a_iLook, a_pos);

      float ang = a_iMeta.z;
      float ca = cos(ang);
      float sa = sin(ang);
      vec3 rotPos = vec3(
        pIso.x * ca + pIso.z * sa,
        pIso.y,
        -pIso.x * sa + pIso.z * ca
      );
      float sy = (a_iLook.w > 0.5)
        ? max(0.0, rotPos.y)
        : max(0.0, (a_iMeta.x + rotPos.y) - sampleTerrainY(a_iPos.xy));
      vec2 projXZ = vec2(
        a_iPos.x + rotPos.x - sy * 0.78,
        a_iPos.y + rotPos.z - sy * 0.60
      );
      float shY = sampleTerrainY(projXZ) + 1.05;
      gl_Position = u_vp * vec4(projXZ.x, shY, projXZ.y, 1.0);
      v_xz = projXZ;
      v_h = pIso.y / max(1.0, h);
    }
  `;

  const SHADOW_FS = `#version 300 es
    precision highp float;

    uniform vec2 u_dims;

    in vec2 v_xz;
    in float v_h;

    out vec4 fragColor;

    void main() {
      if (v_xz.x < 0.0 || v_xz.x > u_dims.x || v_xz.y < 0.0 || v_xz.y > u_dims.y) discard;
      float alpha = mix(0.46, 0.20, smoothstep(0.0, 1.0, v_h));
      fragColor = vec4(0.025, 0.038, 0.085, alpha);
    }
  `;

  // ---- Pass 4c: 3D Civic City Halls & Rooftop Sacred Finials ----
  const HALL_VS = `#version 300 es
    uniform float u_time;
    out vec2 v_flagUV;
    layout(location = 0) in vec3 a_pos;
    layout(location = 1) in vec3 a_nrm;
    layout(location = 2) in float a_part;

    layout(location = 3) in vec4 a_iPos;   // x, z, radius, height
    layout(location = 4) in vec4 a_iColor; // unused
    layout(location = 5) in vec4 a_iMeta;  // yOffset, unused, facing, unused

    uniform mat4 u_vp;

    out vec3 v_worldPos;
    out vec3 v_nrm;
    out float v_partY;
    out float v_part;

    void main() {
      float ang = a_iMeta.z;
      float ca = cos(ang);
      float sa = sin(ang);
      vec3 rotPos = vec3(
        a_pos.x * ca + a_pos.z * sa,
        a_pos.y,
        -a_pos.x * sa + a_pos.z * ca
      );
      vec3 rotNrm = normalize(vec3(
        a_nrm.x * ca + a_nrm.z * sa,
        a_nrm.y,
        -a_nrm.x * sa + a_nrm.z * ca
      ));

      v_flagUV = vec2(0.0);
      if (a_part >= 10.0) {
        // Keep the hoist pinned. Let the fly curl, sag and lift with each gust.
        v_flagUV = a_nrm.xy;
        float u = v_flagUV.x, v = v_flagUV.y;
        float gust = sin(1.17*u_time + a_part*1.42);
        float direction = -0.18 + 0.16*gust + 0.08*sin(0.65*u_time);
        vec2 wind = vec2(cos(direction),sin(direction));
        vec2 crosswind = vec2(-wind.y,wind.x);
        float phase = u*8.8 - 4.2*u_time + a_part*2.13 + 0.8*v;
        float wave = (0.068 + 0.017*gust)*sin(phase) + 0.019*sin(phase*1.9-v*1.5);
        vec2 anchor = vec2(a_pos.z*sa,a_pos.z*ca);
        rotPos.xz = anchor + wind*(a_pos.x - u*0.035*wave) + crosswind*u*wave;
        rotPos.y += u*(-0.063*u + 0.022*gust + 0.022*sin(phase+v));
        rotNrm = vec3(crosswind.x,0.0,crosswind.y);
      }
      float r = a_iPos.z;
      float h = a_iPos.w;
      vec3 worldPos = vec3(a_iPos.x + rotPos.x * r, a_iMeta.x + rotPos.y * h, a_iPos.y + rotPos.z * r);

      gl_Position = u_vp * vec4(worldPos, 1.0);
      v_worldPos = worldPos;
      v_nrm = rotNrm;
      v_partY = a_pos.y;
      v_part = a_part;
    }
  `;

  const HALL_FS = `#version 300 es
    precision highp float;
    in vec2 v_flagUV;

    uniform vec3 u_camPos;
    uniform vec3 u_polCol;
    uniform vec3 u_flagField, u_flagStripe, u_flagMark;
    uniform vec3 u_faithCol;
    uniform vec2 u_tributePulse;
    uniform vec3 u_tributeCol;
    uniform float u_time;

    in vec3 v_worldPos;
    in vec3 v_nrm;
    in float v_partY;
    in float v_part;

    out vec4 fragColor;

    vec3 muteSat(vec3 c, float sat) {
      float luma = dot(c, vec3(0.299, 0.587, 0.114));
      return mix(vec3(luma), c, sat);
    }

    void main() {
      vec3 N = normalize(v_nrm);
      vec3 V = normalize(u_camPos - v_worldPos);

      vec3 L1 = normalize(vec3(0.58, 0.66, 0.46));
      vec3 L2 = normalize(vec3(-0.65, 0.42, -0.55));
      float diff1 = max(dot(N, L1), 0.0);
      float diff2 = max(dot(N, L2), 0.0);

      vec3 H = normalize(L1 + V);
      float spec = pow(max(dot(N, H), 0.0), 32.0);
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);
      float ao = mix(0.68, 1.0, smoothstep(0.0, 0.35, v_partY));
      float hallHaze = smoothstep(2800.0, 8600.0, length(u_camPos - v_worldPos)) * 0.30;
      vec3 hazeCol = vec3(0.24, 0.25, 0.34);

      if (v_part > 9.5) {
        // Use the same city palette as the plaza, on both faces.
        vec2 uv = v_flagUV;
        vec2 d = (uv-0.5)*vec2(1.65,1.0);
        float radius = length(d);
        float band, mark;
        if (v_part < 10.5) {
          band = step(0.5,uv.y);
          mark = radius-0.215;
        } else if (v_part < 11.5) {
          band = step(abs(d.y),0.21);
          mark = abs(d.x)+abs(d.y)-0.30;
        } else if (v_part < 12.5) {
          band = step(uv.x+abs(d.y),0.52);
          mark = length(d+vec2(0.49,0.0))-0.134;
        } else if (v_part < 13.5) {
          band = step(min(abs(d.x),abs(d.y)),0.14);
          mark = radius-0.13;
        } else if (v_part < 14.5) {
          band = step(0.45,uv.x);
          mark = max(length(d+vec2(0.06,0.0))-0.28,0.233-length(d-vec2(0.075,0.058)));
        } else {
          band = step(abs(abs(d.y)-0.22),0.088);
          mark = abs(radius-0.215)-0.043;
        }
        vec3 fabric = mix(u_flagField,u_flagStripe,band);
        float aa = max(0.004,0.5*fwidth(mark));
        fabric = mix(fabric,u_flagMark,1.0-smoothstep(-aa,aa,mark));
        vec3 clothN = normalize(cross(dFdx(v_worldPos),dFdy(v_worldPos)));
        float shade = 0.69 + 0.32*abs(dot(clothN,L1)) + 0.12*dot(clothN,L2);
        fragColor = vec4(mix(fabric*shade,hazeCol,hallHaze),1.0);
        return;
      }

      vec3 polMuted = muteSat(u_polCol, 0.42);
      vec3 faithMuted = muteSat(u_faithCol, 0.44);

      if (v_part > 2.5 && v_part < 3.5) {
        // Sacred luminous leaded stained-glass windows & sanctum lanterns driven by major Faith
        float pulse = 0.92 + 0.08 * sin(u_time * 2.1 + v_worldPos.x * 0.015 + v_worldPos.z * 0.015);
        float leadY = smoothstep(0.06, 0.17, abs(fract(v_partY * 20.0) - 0.5));
        float leadXZ = smoothstep(0.05, 0.14, abs(fract((v_worldPos.x + v_worldPos.z) * 0.125) - 0.5));
        float leadDiag = smoothstep(0.05, 0.15, abs(fract((v_worldPos.x - v_worldPos.z) * 0.11) - 0.5));
        float tracery = 0.60 + 0.40 * leadY * min(leadXZ, 0.5 + 0.5 * leadDiag);
        float coreWarm = smoothstep(0.0, 0.45, leadY * leadXZ) * 0.26;
        vec3 glowCol = mix(faithMuted, vec3(0.95, 0.91, 0.82), 0.54 + coreWarm);
        vec3 col = glowCol * (0.82 + 0.22 * diff1) * pulse * tracery + glowCol * fresnel * 0.30;
        if (u_tributePulse.x > 0.001) {
          float drainWave = 0.65 + 0.35 * sin(v_partY * 6.0 - u_time * 10.0);
          col = mix(col * (1.0 - u_tributePulse.x * 0.22), u_tributeCol * 1.05, u_tributePulse.x * 0.40 * drainWave);
        }
        if (u_tributePulse.y > 0.001) {
          col += u_tributeCol * u_tributePulse.y * (0.58 + 0.26 * sin(u_time * 9.0 + v_partY * 5.0));
        }
        fragColor = vec4(mix(col, hazeCol, hallHaze * 0.55), 1.0);
        return;
      }

      if (v_part >= 4.5 && v_part < 5.5) {
        // Antique brushed gold & champagne bronze filigree
        vec3 brassCol = mix(vec3(0.76, 0.67, 0.48), faithMuted, 0.08);
        float broadSpec = pow(max(dot(N, H), 0.0), 16.0);
        float crispSpec = pow(max(dot(N, H), 0.0), 64.0);
        vec3 col = brassCol * ao * (vec3(0.46, 0.45, 0.48) + vec3(0.98, 0.90, 0.78) * (0.64 * diff1) + vec3(0.68, 0.76, 0.88) * (0.26 * diff2))
                 + vec3(0.96, 0.90, 0.76) * broadSpec * 0.26
                 + vec3(0.98, 0.94, 0.84) * crispSpec * 0.52
                 + mix(brassCol, vec3(0.94, 0.90, 0.80), 0.40) * fresnel * 0.30;
        col += u_tributeCol * (u_tributePulse.x * 0.26 + u_tributePulse.y * 0.52) * (0.7 + 0.3 * fresnel);
        fragColor = vec4(mix(col, hazeCol, hallHaze), 1.0);
        return;
      }

      if (v_part >= 3.5 && v_part < 4.5) {
        // Celestial Rooftop Crown Finial with champagne patina
        float crownPulse = 0.93 + 0.07 * sin(u_time * 2.5);
        vec3 finCol = mix(faithMuted, vec3(0.88, 0.84, 0.74), 0.50);
        vec3 col = finCol * crownPulse * (vec3(0.54, 0.54, 0.58) + vec3(0.98, 0.90, 0.78) * (0.60 * diff1) + vec3(0.68, 0.76, 0.88) * (0.24 * diff2))
                 + vec3(0.98, 0.94, 0.84) * pow(max(dot(N, H), 0.0), 48.0) * 0.46
                 + mix(finCol, vec3(0.94, 0.91, 0.82), 0.45) * fresnel * 0.38;
        col += u_tributeCol * (u_tributePulse.x * 0.34 + u_tributePulse.y * 0.68) * (0.65 + 0.35 * fresnel);
        fragColor = vec4(mix(col, hazeCol, hallHaze), 1.0);
        return;
      }

      vec3 baseCol;
      float specAmt = 0.28;
      if (v_part > 7.5) {
        // Sacred Alabaster-White Cathedral Roofs & Spires
        float seamWave = sin(v_worldPos.x * 0.44 + v_worldPos.z * 0.44);
        float seam = 0.92 + 0.08 * pow(max(0.0, seamWave * 0.5 + 0.5), 2.2);
        baseCol = vec3(0.88, 0.88, 0.90) * seam;
        specAmt = 0.36;
      } else if (v_part > 6.5) {
        // Muted Ochre-Yellow Temple Roofs & Domes
        float seamWave = sin(v_worldPos.x * 0.44 + v_worldPos.z * 0.44);
        float seam = 0.91 + 0.09 * pow(max(0.0, seamWave * 0.5 + 0.5), 2.2);
        baseCol = mix(vec3(0.76, 0.68, 0.42), vec3(0.84, 0.78, 0.56), smoothstep(1.1, 2.3, v_partY) * 0.24) * seam;
        specAmt = 0.38;
      } else if (v_part > 5.5) {
        // Muted Terracotta / Venetian Red Dome & Roofs
        float seamWave = sin(v_worldPos.x * 0.44 + v_worldPos.z * 0.44);
        float seam = 0.90 + 0.10 * pow(max(0.0, seamWave * 0.5 + 0.5), 2.2);
        baseCol = mix(vec3(0.62, 0.30, 0.28), vec3(0.72, 0.40, 0.34), smoothstep(1.1, 2.3, v_partY) * 0.22) * seam;
        specAmt = 0.40;
      } else if (v_part > 1.5) {
        // Dark structural basalt plinth, mullions & trim
        baseCol = mix(vec3(0.14, 0.17, 0.22), polMuted, 0.12);
        specAmt = 0.18;
      } else if (v_part > 0.5) {
        // Muted Slate / Patina Cathedral Domes & Roofs with standing-seam ribs
        float seamWave = sin(v_worldPos.x * 0.44 + v_worldPos.z * 0.44);
        float seam = 0.90 + 0.10 * pow(max(0.0, seamWave * 0.5 + 0.5), 2.2);
        vec3 roofTone = mix(vec3(0.42, 0.47, 0.54), polMuted, 0.58);
        vec3 crestTint = mix(roofTone, vec3(0.78, 0.75, 0.68), smoothstep(1.3, 2.5, v_partY) * 0.18);
        baseCol = crestTint * seam;
        specAmt = 0.38;
      } else {
        // Warm Luminous Sacred Travertine / Ivory Temple Marble with subtle veining & upward sun warmth
        float courseY = v_partY * 22.0;
        float rowIdx = floor(courseY);
        float mortarY = smoothstep(0.04, 0.14, fract(courseY));
        float blockX = (v_worldPos.x + v_worldPos.z) * 0.12 + mod(rowIdx, 2.0) * 0.5;
        float mortarX = smoothstep(0.03, 0.11, fract(blockX));
        float vein = 0.96 + 0.04 * sin(v_worldPos.x * 0.14 + v_worldPos.y * 0.22 + sin(v_worldPos.z * 0.11) * 2.0);
        float blockTint = 0.95 + 0.05 * sin(rowIdx * 3.7 + floor(blockX) * 5.3);
        float ashlar = (0.89 + 0.11 * mortarY * mortarX) * blockTint * vein;
        vec3 marble = mix(vec3(0.84, 0.82, 0.78), polMuted, 0.07);
        marble = mix(marble, vec3(0.92, 0.89, 0.84), smoothstep(0.4, 2.5, v_partY) * 0.14);
        baseCol = marble * ashlar;
        specAmt = 0.22;
      }

      vec3 col = baseCol * ao * (vec3(0.42, 0.43, 0.48) + vec3(0.96, 0.88, 0.78) * (0.62 * diff1) + vec3(0.68, 0.76, 0.88) * (0.26 * diff2));
      col += vec3(0.98, 0.93, 0.84) * spec * specAmt;
      col += mix(baseCol, vec3(0.94, 0.90, 0.82), 0.30) * fresnel * 0.20;
      col = muteSat(col, 0.84);
      if (u_tributePulse.x > 0.001) {
        float sendWave = smoothstep(0.0, 0.35, sin(v_partY * 4.5 - u_time * 9.0));
        float lowerDrain = 1.0 - smoothstep(0.0, 1.8, v_partY);
        col *= 1.0 - u_tributePulse.x * 0.14 * lowerDrain;
        col += u_tributeCol * u_tributePulse.x * sendWave * (0.22 + 0.16 * fresnel);
      }
      if (u_tributePulse.y > 0.001) {
        float recvWave = smoothstep(0.0, 0.35, sin(v_partY * 4.2 + u_time * 8.5));
        col += u_tributeCol * u_tributePulse.y * (0.14 + 0.24 * recvWave + 0.20 * fresnel);
      }
      fragColor = vec4(mix(col, hazeCol, hallHaze), 1.0);
    }
  `;

  function createMeshBuilder() {
    return { verts: [], indices: [] };
  }

  function pushMeshVert(mb, px, py, pz, nx, ny, nz, part) {
    const idx = mb.verts.length / 7;
    mb.verts.push(px, py, pz, nx, ny, nz, part);
    return idx;
  }

  function addEllipsoid(mb, cx, cy, cz, rx, ry, rz, segU, segV, part) {
    const base = mb.verts.length / 7;
    const cols = segU + 1;
    for (let v = 0; v <= segV; v++) {
      const phi = (v / segV) * Math.PI;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      for (let u = 0; u <= segU; u++) {
        const th = (u / segU) * Math.PI * 2;
        const ct = Math.cos(th);
        const st = Math.sin(th);
        const lx = sp * ct;
        const ly = -cp;
        const lz = sp * st;
        let nx = lx / Math.max(1e-4, rx);
        let ny = ly / Math.max(1e-4, ry);
        let nz = lz / Math.max(1e-4, rz);
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;
        pushMeshVert(mb, cx + lx * rx, cy + ly * ry, cz + lz * rz, nx, ny, nz, part);
      }
    }
    for (let v = 0; v < segV; v++) {
      for (let u = 0; u < segU; u++) {
        const a = base + v * cols + u;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        mb.indices.push(a, b, d, a, d, c);
      }
    }

  }

  function addLathe(mb, rings, seg, ox, oz, part) {
    const base = mb.verts.length / 7;
    const cols = seg + 1;
    const rCount = rings.length;
    for (let rIdx = 0; rIdx < rCount; rIdx++) {
      const prev = rings[Math.max(0, rIdx - 1)];
      const cur = rings[rIdx];
      const next = rings[Math.min(rCount - 1, rIdx + 1)];
      const dy = next[0] - prev[0];
      const dr = (next[1] + next[2]) * 0.5 - (prev[1] + prev[2]) * 0.5;
      let ny = -dr;
      let nr = dy;
      if (rIdx === 0) { ny = -1; nr = 0; }
      else if (rIdx === rCount - 1) { ny = 1; nr = 0; }
      const nLen = Math.hypot(nr, ny) || 1;
      ny /= nLen;
      nr /= nLen;

      for (let s = 0; s <= seg; s++) {
        const th = (s / seg) * Math.PI * 2;
        const ct = Math.cos(th);
        const st = Math.sin(th);
        const nrx = nr * ct * (cur[2] / Math.max(1e-4, cur[1]));
        const nrz = nr * st;
        const nl = Math.hypot(nrx, ny, nrz) || 1;
        pushMeshVert(
          mb,
          ox + cur[1] * ct,
          cur[0],
          oz + cur[2] * st,
          nrx / nl,
          ny / nl,
          nrz / nl,
          part
        );
      }
    }
    for (let rIdx = 0; rIdx < rCount - 1; rIdx++) {
      for (let s = 0; s < seg; s++) {
        const a = base + rIdx * cols + s;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        mb.indices.push(a, b, d, a, d, c);
      }
    }

  }

  function addCapsule(mb, x0, y0, z0, x1, y1, z1, r0, r1, seg, part) {
    const Y_SCALE = 3.45;
    const Y0 = y0 * Y_SCALE;
    const Y1 = y1 * Y_SCALE;
    const ax = x1 - x0;
    const ay = Y1 - Y0;
    const az = z1 - z0;
    const len = Math.hypot(ax, ay, az) || 1;
    const dx = ax / len;
    const dy = ay / len;
    const dz = az / len;

    // Build orthonormal tangent frame (u, v, axis) in isotropic space
    const refX = Math.abs(dy) > 0.9 ? 1 : 0;
    const refY = Math.abs(dy) > 0.9 ? 0 : 1;
    let ux = refY * dz - 0 * dy;
    let uy = 0 * dx - refX * dz;
    let uz = refX * dy - refY * dx;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen; uy /= uLen; uz /= uLen;
    const vx = dy * uz - dz * uy;
    const vy = dz * ux - dx * uz;
    const vz = dx * uy - dy * ux;

    const base = mb.verts.length / 7;
    const cols = seg + 1;
    const slope = (r0 - r1) / len;

    let c0x = -dx, c0y = -dy * Y_SCALE, c0z = -dz;
    const c0l = Math.hypot(c0x, c0y, c0z) || 1;
    c0x /= c0l; c0y /= c0l; c0z /= c0l;

    let c1x = dx, c1y = dy * Y_SCALE, c1z = dz;
    const c1l = Math.hypot(c1x, c1y, c1z) || 1;
    c1x /= c1l; c1y /= c1l; c1z /= c1l;

    // Ring 0: bottom cap center, Ring 1: bottom rim, Ring 2: top rim, Ring 3: top cap center
    for (let s = 0; s <= seg; s++) {
      pushMeshVert(mb, x0, y0, z0, c0x, c0y, c0z, part);
    }
    for (let s = 0; s <= seg; s++) {
      const th = (s / seg) * Math.PI * 2;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const rx = ux * ct + vx * st;
      const ry = uy * ct + vy * st;
      const rz = uz * ct + vz * st;
      const nx = rx + dx * slope;
      const ny = (ry + dy * slope) * Y_SCALE;
      const nz = rz + dz * slope;
      const nl = Math.hypot(nx, ny, nz) || 1;
      pushMeshVert(mb, x0 + rx * r0, (Y0 + ry * r0) / Y_SCALE, z0 + rz * r0, nx / nl, ny / nl, nz / nl, part);
    }
    for (let s = 0; s <= seg; s++) {
      const th = (s / seg) * Math.PI * 2;
      const ct = Math.cos(th);
      const st = Math.sin(th);
      const rx = ux * ct + vx * st;
      const ry = uy * ct + vy * st;
      const rz = uz * ct + vz * st;
      const nx = rx + dx * slope;
      const ny = (ry + dy * slope) * Y_SCALE;
      const nz = rz + dz * slope;
      const nl = Math.hypot(nx, ny, nz) || 1;
      pushMeshVert(mb, x1 + rx * r1, (Y1 + ry * r1) / Y_SCALE, z1 + rz * r1, nx / nl, ny / nl, nz / nl, part);
    }
    for (let s = 0; s <= seg; s++) {
      pushMeshVert(mb, x1, y1, z1, c1x, c1y, c1z, part);
    }

    for (let ring = 0; ring < 3; ring++) {
      for (let s = 0; s < seg; s++) {
        const a = base + ring * cols + s;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        mb.indices.push(a, b, d, a, d, c);
      }
    }

  }

  // Smooth limb segment with hemispherical end caps (cap rings = 0 gives a flat end hidden inside a neighbouring part)
  function addRoundCapsule(mb, x0, y0, z0, x1, y1, z1, r0, r1, seg, part, capStart, capEnd) {
    const Y_SCALE = 3.45;
    const Y0 = y0 * Y_SCALE;
    const Y1 = y1 * Y_SCALE;
    const ax = x1 - x0;
    const ay = Y1 - Y0;
    const az = z1 - z0;
    const len = Math.hypot(ax, ay, az) || 1;
    const dx = ax / len;
    const dy = ay / len;
    const dz = az / len;
    const refX = Math.abs(dy) > 0.9 ? 1 : 0;
    const refY = Math.abs(dy) > 0.9 ? 0 : 1;
    let ux = refY * dz;
    let uy = -refX * dz;
    let uz = refX * dy - refY * dx;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen; uy /= uLen; uz /= uLen;
    const vx = dy * uz - dz * uy;
    const vy = dz * ux - dx * uz;
    const vz = dx * uy - dy * ux;
    const slope = (r0 - r1) / len;
    const cs = capStart === undefined ? 2 : capStart;
    const ce = capEnd === undefined ? 2 : capEnd;
    const rings = [];
    if (cs > 0) {
      for (let i = 0; i <= cs; i++) {
        const phi = (Math.PI / 2) * (1 - i / cs);
        rings.push({ at: 0, off: -r0 * Math.sin(phi), rho: r0 * Math.cos(phi), nr: Math.cos(phi), na: i === cs ? slope : -Math.sin(phi) });
      }
    } else {
      rings.push({ at: 0, off: 0, rho: 0, nr: 0, na: -1 });
      rings.push({ at: 0, off: 0, rho: r0, nr: 0, na: -1 });
      rings.push({ at: 0, off: 0, rho: r0, nr: 1, na: slope });
    }
    if (ce > 0) {
      for (let i = 0; i <= ce; i++) {
        const phi = (Math.PI / 2) * (i / ce);
        rings.push({ at: 1, off: r1 * Math.sin(phi), rho: r1 * Math.cos(phi), nr: Math.cos(phi), na: i === 0 ? slope : Math.sin(phi) });
      }
    } else {
      rings.push({ at: 1, off: 0, rho: r1, nr: 1, na: slope });
      rings.push({ at: 1, off: 0, rho: r1, nr: 0, na: 1 });
      rings.push({ at: 1, off: 0, rho: 0, nr: 0, na: 1 });
    }
    const base = mb.verts.length / 7;
    const cols = seg + 1;
    for (let ri = 0; ri < rings.length; ri++) {
      const R = rings[ri];
      const cx = (R.at ? x1 : x0) + dx * R.off;
      const cy = (R.at ? Y1 : Y0) + dy * R.off;
      const cz = (R.at ? z1 : z0) + dz * R.off;
      for (let s = 0; s <= seg; s++) {
        const th = (s / seg) * Math.PI * 2;
        const ct = Math.cos(th);
        const st = Math.sin(th);
        const rx = ux * ct + vx * st;
        const ry = uy * ct + vy * st;
        const rz = uz * ct + vz * st;
        const nx = rx * R.nr + dx * R.na;
        const ny = (ry * R.nr + dy * R.na) * Y_SCALE;
        const nz = rz * R.nr + dz * R.na;
        const nl = Math.hypot(nx, ny, nz) || 1;
        pushMeshVert(mb, cx + rx * R.rho, (cy + ry * R.rho) / Y_SCALE, cz + rz * R.rho, nx / nl, ny / nl, nz / nl, part);
      }
    }
    for (let ri = 0; ri < rings.length - 1; ri++) {
      for (let s = 0; s < seg; s++) {
        const a = base + ri * cols + s;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        mb.indices.push(a, b, d, a, d, c);
      }
    }
  }

  function finalizeMesh(mb) {
    return {
      vertices: new Float32Array(mb.verts),
      indices: new Uint16Array(mb.indices),
      indexCount: mb.indices.length
    };
  }

  function addQuadOutward(mb, p0, p1, p2, p3, nx, ny, nz, part) {
    const base = mb.verts.length / 7;
    pushMeshVert(mb, p0[0], p0[1], p0[2], nx, ny, nz, part);
    pushMeshVert(mb, p1[0], p1[1], p1[2], nx, ny, nz, part);
    pushMeshVert(mb, p2[0], p2[1], p2[2], nx, ny, nz, part);
    pushMeshVert(mb, p3[0], p3[1], p3[2], nx, ny, nz, part);
    mb.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function addBox(mb, cx, cy, cz, sx, sy, sz, part) {
    const x0 = cx - sx * 0.5, x1 = cx + sx * 0.5;
    const y0 = cy - sy * 0.5, y1 = cy + sy * 0.5;
    const z0 = cz - sz * 0.5, z1 = cz + sz * 0.5;
    addQuadOutward(mb, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 1, 0, 0, part);
    addQuadOutward(mb, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], -1, 0, 0, part);
    addQuadOutward(mb, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 1, 0, part);
    addQuadOutward(mb, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, -1, 0, part);
    addQuadOutward(mb, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, 1, part);
    addQuadOutward(mb, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, -1, part);
  }

  function addPrism(mb, cx, y0, y1, cz, rBot, rTop, sides, rotOff, part) {
    const dy = y1 - y0;
    const midY = (y0 + y1) * 0.5;
    for (let i = 0; i < sides; i++) {
      const a0 = rotOff + (i / sides) * Math.PI * 2;
      const a1 = rotOff + ((i + 1) / sides) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const bx0 = cx + c0 * rBot, bz0 = cz + s0 * rBot;
      const bx1 = cx + c1 * rBot, bz1 = cz + s1 * rBot;
      const tx0 = cx + c0 * rTop, tz0 = cz + s0 * rTop;
      const tx1 = cx + c1 * rTop, tz1 = cz + s1 * rTop;

      const midA = (a0 + a1) * 0.5;
      const radialX = Math.cos(midA);
      const radialZ = Math.sin(midA);
      const dr = rBot - rTop;
      const edgeLen = Math.hypot(dr, dy) || 1;
      const nHoriz = dy / edgeLen;
      const nVert = dr / edgeLen;
      const nx = radialX * nHoriz;
      const ny = nVert;
      const nz = radialZ * nHoriz;

      if (rTop > 1e-4) {
        addQuadOutward(mb, [bx1, y0, bz1], [bx0, y0, bz0], [tx0, y1, tz0], [tx1, y1, tz1], nx, ny, nz, part);
      } else {
        const base = mb.verts.length / 7;
        pushMeshVert(mb, bx1, y0, bz1, nx, ny, nz, part);
        pushMeshVert(mb, bx0, y0, bz0, nx, ny, nz, part);
        pushMeshVert(mb, cx, y1, cz, nx, ny, nz, part);
        mb.indices.push(base, base + 1, base + 2);
      }
    }

    if (rTop > 1e-4) {
      const topCenter = pushMeshVert(mb, cx, y1, cz, 0, 1, 0, part);
      const ringBase = mb.verts.length / 7;
      for (let i = 0; i < sides; i++) {
        const a = rotOff + (i / sides) * Math.PI * 2;
        pushMeshVert(mb, cx + Math.cos(a) * rTop, y1, cz + Math.sin(a) * rTop, 0, 1, 0, part);
      }
      for (let i = 0; i < sides; i++) {
        mb.indices.push(topCenter, ringBase + ((i + 1) % sides), ringBase + i);
      }
    }
    if (rBot > 1e-4) {
      const botCenter = pushMeshVert(mb, cx, y0, cz, 0, -1, 0, part);
      const ringBase = mb.verts.length / 7;
      for (let i = 0; i < sides; i++) {
        const a = rotOff + (i / sides) * Math.PI * 2;
        pushMeshVert(mb, cx + Math.cos(a) * rBot, y0, cz + Math.sin(a) * rBot, 0, -1, 0, part);
      }
      for (let i = 0; i < sides; i++) {
        mb.indices.push(botCenter, ringBase + i, ringBase + ((i + 1) % sides));
      }
    }
  }

  function addGableRoof(mb, cx, y0, cz, sx, sy, sz, ridgeAlongZ, part) {
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    const y1 = y0 + sy;
    if (ridgeAlongZ) {
      const nLen = Math.hypot(sy, hx) || 1;
      const nx = sy / nLen;
      const ny = hx / nLen;
      // Right (+X) and Left (-X) sloped roofs
      addQuadOutward(mb, [cx + hx, y0, cz + hz], [cx + hx, y0, cz - hz], [cx, y1, cz - hz], [cx, y1, cz + hz], nx, ny, 0, part);
      addQuadOutward(mb, [cx - hx, y0, cz - hz], [cx - hx, y0, cz + hz], [cx, y1, cz + hz], [cx, y1, cz - hz], -nx, ny, 0, part);
      // Front (+Z) and Back (-Z) gable triangles
      let b = mb.verts.length / 7;
      pushMeshVert(mb, cx - hx, y0, cz + hz, 0, 0, 1, part);
      pushMeshVert(mb, cx + hx, y0, cz + hz, 0, 0, 1, part);
      pushMeshVert(mb, cx, y1, cz + hz, 0, 0, 1, part);
      mb.indices.push(b, b + 1, b + 2);

      b = mb.verts.length / 7;
      pushMeshVert(mb, cx + hx, y0, cz - hz, 0, 0, -1, part);
      pushMeshVert(mb, cx - hx, y0, cz - hz, 0, 0, -1, part);
      pushMeshVert(mb, cx, y1, cz - hz, 0, 0, -1, part);
      mb.indices.push(b, b + 1, b + 2);
    } else {
      const nLen = Math.hypot(sy, hz) || 1;
      const nz = sy / nLen;
      const ny = hz / nLen;
      addQuadOutward(mb, [cx - hx, y0, cz + hz], [cx + hx, y0, cz + hz], [cx + hx, y1, cz], [cx - hx, y1, cz], 0, ny, nz, part);
      addQuadOutward(mb, [cx + hx, y0, cz - hz], [cx - hx, y0, cz - hz], [cx - hx, y1, cz], [cx + hx, y1, cz], 0, ny, -nz, part);
      let b = mb.verts.length / 7;
      pushMeshVert(mb, cx + hx, y0, cz + hz, 1, 0, 0, part);
      pushMeshVert(mb, cx + hx, y0, cz - hz, 1, 0, 0, part);
      pushMeshVert(mb, cx + hx, y1, cz, 1, 0, 0, part);
      mb.indices.push(b, b + 1, b + 2);

      b = mb.verts.length / 7;
      pushMeshVert(mb, cx - hx, y0, cz - hz, -1, 0, 0, part);
      pushMeshVert(mb, cx - hx, y0, cz + hz, -1, 0, 0, part);
      pushMeshVert(mb, cx - hx, y1, cz, -1, 0, 0, part);
      mb.indices.push(b, b + 1, b + 2);
    }
    addQuadOutward(mb, [cx - hx, y0, cz - hz], [cx + hx, y0, cz - hz], [cx + hx, y0, cz + hz], [cx - hx, y0, cz + hz], 0, -1, 0, part);
  }

  function addIsoCapsule(mb, x0, y0, z0, x1, y1, z1, r0, r1, seg, part) {
    const ax = x1 - x0;
    const ay = y1 - y0;
    const az = z1 - z0;
    const len = Math.hypot(ax, ay, az) || 1;
    const dx = ax / len;
    const dy = ay / len;
    const dz = az / len;
    const refX = Math.abs(dy) > 0.9 ? 1 : 0;
    const refY = Math.abs(dy) > 0.9 ? 0 : 1;
    let ux = refY * dz;
    let uy = -refX * dz;
    let uz = refX * dy - refY * dx;
    const uLen = Math.hypot(ux, uy, uz) || 1;
    ux /= uLen; uy /= uLen; uz /= uLen;
    const vx = dy * uz - dz * uy;
    const vy = dz * ux - dx * uz;
    const vz = dx * uy - dy * ux;

    const ringCount = 5;
    const cols = seg + 1;
    const base = mb.verts.length / 7;
    for (let r = 0; r < ringCount; r++) {
      let t = r / (ringCount - 1);
      let capOff = 0;
      let rad = r0 * (1 - t) + r1 * t;
      if (r === 0) { capOff = -r0 * 0.55; rad = r0 * 0.35; }
      else if (r === ringCount - 1) { capOff = r1 * 0.55; rad = r1 * 0.35; }
      const px = x0 + ax * t + dx * capOff;
      const py = y0 + ay * t + dy * capOff;
      const pz = z0 + az * t + dz * capOff;
      const capAxial = r === 0 ? -0.75 : (r === ringCount - 1 ? 0.75 : 0);
      for (let s = 0; s <= seg; s++) {
        const th = (s / seg) * Math.PI * 2;
        const ct = Math.cos(th);
        const st = Math.sin(th);
        const offX = ux * ct + vx * st;
        const offY = uy * ct + vy * st;
        const offZ = uz * ct + vz * st;
        let nx = offX + dx * capAxial;
        let ny = offY + dy * capAxial;
        let nz = offZ + dz * capAxial;
        const nl = Math.hypot(nx, ny, nz) || 1;
        pushMeshVert(mb, px + offX * rad, py + offY * rad, pz + offZ * rad, nx / nl, ny / nl, nz / nl, part);
      }
    }
    for (let r = 0; r < ringCount - 1; r++) {
      for (let s = 0; s < seg; s++) {
        const a = base + r * cols + s;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        mb.indices.push(a, b, d, a, d, c);
      }
    }
  }

  function addRotBox(mb, cx, cy, cz, sx, sy, sz, yaw, part) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const xf = (lx, ly, lz) => [cx + lx * ca + lz * sa, cy + ly, cz - lx * sa + lz * ca];
    const rn = (nx, ny, nz) => [nx * ca + nz * sa, ny, -nx * sa + nz * ca];
    let n = rn(1, 0, 0);
    addQuadOutward(mb, xf(hx, -hy, hz), xf(hx, -hy, -hz), xf(hx, hy, -hz), xf(hx, hy, hz), n[0], n[1], n[2], part);
    n = rn(-1, 0, 0);
    addQuadOutward(mb, xf(-hx, -hy, -hz), xf(-hx, -hy, hz), xf(-hx, hy, hz), xf(-hx, hy, -hz), n[0], n[1], n[2], part);
    addQuadOutward(mb, xf(-hx, hy, hz), xf(hx, hy, hz), xf(hx, hy, -hz), xf(-hx, hy, -hz), 0, 1, 0, part);
    addQuadOutward(mb, xf(-hx, -hy, -hz), xf(hx, -hy, -hz), xf(hx, -hy, hz), xf(-hx, -hy, hz), 0, -1, 0, part);
    n = rn(0, 0, 1);
    addQuadOutward(mb, xf(-hx, -hy, hz), xf(hx, -hy, hz), xf(hx, hy, hz), xf(-hx, hy, hz), n[0], n[1], n[2], part);
    n = rn(0, 0, -1);
    addQuadOutward(mb, xf(hx, -hy, -hz), xf(-hx, -hy, -hz), xf(-hx, hy, -hz), xf(hx, hy, -hz), n[0], n[1], n[2], part);
  }

  function addColumn(mb, x, y0, y1, z, rad) {
    const h = y1 - y0;
    const plH = Math.min(0.042, h * 0.1);
    addBox(mb, x, y0 + plH * 0.5, z, rad * 2.55, plH, rad * 2.55, 2.0);
    addPrism(mb, x, y0 + plH, y0 + plH + 0.028, z, rad * 1.24, rad * 1.02, 8, Math.PI / 8, 0.0);
    addPrism(mb, x, y0 + plH + 0.028, y1 - 0.068, z, rad, rad * 0.84, 8, Math.PI / 8, 0.0);
    addPrism(mb, x, y1 - 0.068, y1 - 0.022, z, rad * 0.86, rad * 1.28, 8, Math.PI / 8, 5.0);
    addBox(mb, x, y1 - 0.011, z, rad * 2.55, 0.022, rad * 2.55, 0.0);
  }

  function addStaircase(mb, cx, y0, y1, cz, width, depth, steps, dirX, dirZ) {
    const yaw = Math.atan2(dirX, dirZ);
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const stepD = depth / steps;
    const totalH = y1 - y0;
    for (let i = 0; i < steps; i++) {
      const sh = totalH * ((steps - i) / steps);
      const lz = -depth * 0.5 + (i + 0.5) * stepD;
      addRotBox(mb, cx + lz * sa, y0 + sh * 0.5, cz + lz * ca, width, sh, stepD * 1.02, yaw, 0.0);
    }
    const wallH = Math.max(0.05, totalH * 0.74);
    for (let s = -1; s <= 1; s += 2) {
      const lx = s * (width * 0.5 + 0.026);
      addRotBox(mb, cx + lx * ca, y0 + wallH * 0.5, cz - lx * sa, 0.044, wallH, depth * 1.04, yaw, 2.0);
      const lzFront = depth * 0.44;
      const orbX = cx + lx * ca + lzFront * sa;
      const orbZ = cz - lx * sa + lzFront * ca;
      addEllipsoid(mb, orbX, y0 + wallH + 0.02, orbZ, 0.028, 0.028, 0.028, 6, 4, 5.0);
    }
  }

  function addFramedWindow(mb, cx, cy, cz, w, h, depth, yaw) {
    const sa = Math.sin(yaw), ca = Math.cos(yaw);
    addRotBox(mb, cx, cy, cz, w + 0.055, h + 0.055, depth * 0.72, yaw, 2.0);
    addRotBox(mb, cx + 0.012 * sa, cy, cz + 0.012 * ca, w * 0.88, h * 0.88, depth, yaw, 3.0);
    addRotBox(mb, cx + 0.016 * sa, cy, cz + 0.016 * ca, 0.020, h * 0.90, depth * 1.08, yaw, 2.0);
    addRotBox(mb, cx + 0.015 * sa, cy - h * 0.5 - 0.018, cz + 0.015 * ca, w + 0.08, 0.028, depth * 1.25, yaw, 0.0);
    addRotBox(mb, cx + 0.015 * sa, cy + h * 0.5 + 0.018, cz + 0.015 * ca, w + 0.08, 0.028, depth * 1.25, yaw, 5.0);
  }

  function addArchedPortal(mb, cx, y0, cz, w, h, depth, yaw) {
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const pt = (lx, ly, lz) => [cx + lx * ca + lz * sa, y0 + ly, cz - lx * sa + lz * ca];
    // Flanking stone jamb pilasters
    for (let s = -1; s <= 1; s += 2) {
      const [jx, jy, jz] = pt(s * (w * 0.5 + 0.03), h * 0.46, 0);
      addRotBox(mb, jx, jy, jz, 0.055, h * 0.92, depth * 1.15, yaw, 2.0);
    }
    // Recessed luminous portal + fanlight transom + bronze mullion crossbars
    const [dx, dy, dz] = pt(0, h * 0.44, depth * 0.10);
    addRotBox(mb, dx, dy, dz, w * 0.86, h * 0.84, depth * 0.85, yaw, 3.0);
    const [mx, my, mz] = pt(0, h * 0.44, depth * 0.18);
    addRotBox(mb, mx, my, mz, 0.024, h * 0.84, depth * 0.92, yaw, 5.0);
    const [tx, ty, tz] = pt(0, h * 0.72, depth * 0.18);
    addRotBox(mb, tx, ty, tz, w * 0.88, 0.026, depth * 0.92, yaw, 5.0);
    // Molded lintel & gilded keystone pediment
    const [lx, ly, lz] = pt(0, h * 0.93, depth * 0.10);
    addRotBox(mb, lx, ly, lz, w + 0.11, 0.048, depth * 1.30, yaw, 5.0);
    const [kx, ky, kz] = pt(0, h * 0.99, depth * 0.16);
    addRotBox(mb, kx, ky, kz, w * 0.42, 0.058, depth * 1.36, yaw, 0.0);
  }

  function addBalustrade(mb, x1, z1, x2, z2, y, posts) {
    const dx = x2 - x1, dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.04) return;
    const yaw = Math.atan2(dx, dz);
    const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
    // Lower stone curb & top gilded coping rail
    addRotBox(mb, mx, y + 0.015, mz, 0.042, 0.030, len, yaw, 2.0);
    addRotBox(mb, mx, y + 0.092, mz, 0.048, 0.024, len + 0.02, yaw, 5.0);
    const count = Math.max(2, posts | 0);
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      addBox(mb, x1 + dx * t, y + 0.056, z1 + dz * t, 0.024, 0.054, 0.024, 0.0);
    }
  }

  function addCivicBrazier(mb, x, y0, z, scale) {
    const s = scale || 1.0;
    addPrism(mb, x, y0, y0 + 0.09 * s, z, 0.055 * s, 0.036 * s, 6, 0, 2.0);
    addPrism(mb, x, y0 + 0.09 * s, y0 + 0.145 * s, z, 0.028 * s, 0.058 * s, 6, 0, 5.0);
    addEllipsoid(mb, x, y0 + 0.165 * s, z, 0.042 * s, 0.050 * s, 0.042 * s, 6, 4, 3.0);
  }

  function addFlyingButtress(mb, x1, y1, z1, x2, y2, z2, w) {
    const bw = w || 0.048;
    // Outer stone pier + pointed gilded pinnacle
    addPrism(mb, x1, 0.18, y1 + 0.06, z1, bw * 1.45, bw * 1.15, 4, Math.PI / 4, 2.0);
    addPrism(mb, x1, y1 + 0.06, y1 + 0.24, z1, bw * 1.15, 0.012, 4, Math.PI / 4, 5.0);
    // Upper & lower sloped flying stone flyers
    addIsoCapsule(mb, x1, y1, z1, x2, y2, z2, bw * 0.52, bw * 0.44, 5, 0.0);
    addIsoCapsule(mb, x1, y1 * 0.68, z1, x2, y2 * 0.72, z2, bw * 0.44, bw * 0.36, 5, 2.0);
  }

  function addBannerFlag(mb, x, y0, z, poleH, yaw) {
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    addPrism(mb, x, y0, y0 + poleH, z, 0.015, 0.011, 6, 0, 5.0);
    addEllipsoid(mb, x, y0 + poleH + 0.02, z, 0.022, 0.022, 0.022, 6, 3, 5.0);
    // Horizontal gilded crossbar & hanging political heraldry pennant
    addRotBox(mb, x + 0.055 * sa, y0 + poleH - 0.04, z + 0.055 * ca, 0.016, 0.014, 0.12, yaw, 5.0);
    addRotBox(mb, x + 0.062 * sa, y0 + poleH - 0.14, z + 0.062 * ca, 0.014, 0.20, 0.10, yaw, 1.0);
  }

  function buildCityHallGeometry(styleIdx) {
    const mb = createMeshBuilder();
    let topY = 2.22;
    let finialZ = 0.0;

    if (styleIdx === 0) {
      // Aurelia Basin: Grand Imperial Capitol Rotunda (broad base, taller stature & imperial RED dome)
      topY = 2.22;
      addPrism(mb, 0, 0.0, 0.08, 0, 1.24, 1.18, 16, Math.PI / 16, 2.0);
      addPrism(mb, 0, 0.08, 0.17, 0, 1.12, 1.07, 16, Math.PI / 16, 0.0);
      addPrism(mb, 0, 0.17, 0.24, 0, 1.02, 0.99, 16, 0, 2.0);
      addPrism(mb, 0, 0.23, 0.255, 0, 1.00, 1.00, 16, 0, 5.0);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const sa = Math.sin(a), ca = Math.cos(a);
        addStaircase(mb, sa * 1.10, 0.0, 0.24, ca * 1.10, 0.44, 0.28, 5, sa, ca);
        const a1 = a + 0.23, a2 = a + Math.PI * 0.5 - 0.23;
        addBalustrade(mb, Math.sin(a1) * 1.00, Math.cos(a1) * 1.00, Math.sin(a2) * 1.00, Math.cos(a2) * 1.00, 0.17, 6);
        addCivicBrazier(mb, Math.sin(a + 0.26) * 1.09, 0.08, Math.cos(a + 0.26) * 1.09, 1.02);
        addCivicBrazier(mb, Math.sin(a - 0.26) * 1.09, 0.08, Math.cos(a - 0.26) * 1.09, 1.02);
        addBannerFlag(mb, Math.sin(a + 0.42) * 1.02, 0.17, Math.cos(a + 0.42) * 1.02, 0.60, a);

        // 4 Cardinal Porticos (+Z hexastyle hero portico, +-X/-Z tetrastyle sanctuary porticos)
        const isFront = i === 0;
        const pW = isFront ? 0.72 : 0.56;
        const pD = isFront ? 0.32 : 0.24;
        const pDist = 0.84;
        const px = sa * pDist, pz = ca * pDist;
        addRotBox(mb, px, 0.54, pz, pW * 0.82, 0.58, 0.18, a, 0.0);
        addArchedPortal(mb, sa * (pDist + 0.05), 0.24, ca * (pDist + 0.05), isFront ? 0.30 : 0.24, 0.48, 0.055, a);
        const cols = isFront ? 6 : 4;
        for (let k = 0; k < cols; k++) {
          const lat = (k / (cols - 1) - 0.5) * (pW * 0.86);
          const colR = pDist + pD * 0.48;
          addColumn(mb, sa * colR + lat * ca, 0.24, 0.84, ca * colR - lat * sa, isFront ? 0.036 : 0.030);
        }
        addRotBox(mb, sa * (pDist + 0.07), 0.87, ca * (pDist + 0.07), pW + 0.05, 0.05, pD + 0.06, a, 5.0);
        addRotBox(mb, sa * (pDist + 0.07), 0.94, ca * (pDist + 0.07), pW * 0.68, 0.10, pD, a, 6.0);
        addRotBox(mb, sa * (pDist + 0.07), 1.02, ca * (pDist + 0.07), pW * 0.36, 0.07, pD * 0.86, a, 5.0);
        addEllipsoid(mb, sa * (pDist + pD * 0.58), 0.94, ca * (pDist + pD * 0.58), 0.048, 0.048, 0.048, 6, 4, 5.0);
        addPrism(mb, sa * (pDist + pD * 0.35), 1.05, 1.16, ca * (pDist + pD * 0.35), 0.036, 0.010, 6, 0, 5.0);
      }

      // Broad Core Rotunda + 16-Column Peristyle + 16 Tall Glowing Windows
      addPrism(mb, 0, 0.24, 0.92, 0, 0.72, 0.72, 16, 0, 0.0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        if (i % 4 !== 0) {
          addColumn(mb, Math.cos(a) * 0.92, 0.24, 0.89, Math.sin(a) * 0.92, 0.040);
        }
        const wa = a + Math.PI / 16;
        addFramedWindow(mb, Math.cos(wa) * 0.70, 0.58, Math.sin(wa) * 0.70, 0.14, 0.38, 0.05, Math.atan2(Math.cos(wa), Math.sin(wa)));
      }
      // Gilded entablature, dentil cornice, frieze & upper promenade parapet with obelisk-urns
      addPrism(mb, 0, 0.88, 0.93, 0, 0.98, 0.98, 16, 0, 5.0);
      addPrism(mb, 0, 0.93, 1.00, 0, 0.96, 0.93, 16, 0, 1.0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const na = ((i + 1) / 16) * Math.PI * 2;
        addBox(mb, Math.cos(a) * 0.94, 0.86, Math.sin(a) * 0.94, 0.036, 0.030, 0.036, 5.0);
        addBalustrade(mb, Math.cos(a) * 0.92, Math.sin(a) * 0.92, Math.cos(na) * 0.92, Math.sin(na) * 0.92, 1.00, 2);
        if (i % 2 === 0) {
          addPrism(mb, Math.cos(a) * 0.90, 1.01, 1.16, Math.sin(a) * 0.90, 0.034, 0.010, 6, 0, 5.0);
        } else {
          addCivicBrazier(mb, Math.cos(a) * 0.88, 1.00, Math.sin(a) * 0.88, 0.78);
        }
      }
      // Elevated Clerestory Drum + 16 Detached Columns + 8 Scroll Buttresses
      addPrism(mb, 0, 1.00, 1.42, 0, 0.68, 0.66, 16, 0, 0.0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        addColumn(mb, ca * 0.74, 1.00, 1.39, sa * 0.74, 0.025);
        const wa = a + Math.PI / 16;
        addFramedWindow(mb, Math.cos(wa) * 0.66, 1.21, Math.sin(wa) * 0.66, 0.12, 0.24, 0.045, Math.atan2(Math.cos(wa), Math.sin(wa)));
        if (i % 2 === 0) {
          addIsoCapsule(mb, ca * 0.90, 1.01, sa * 0.90, ca * 0.70, 1.39, sa * 0.70, 0.030, 0.024, 5, 5.0);
        }
      }
      addPrism(mb, 0, 1.39, 1.43, 0, 0.75, 0.75, 16, 0, 5.0);
      // Soaring 16-Ribbed Imperial RED Dome + 8 Circular Oculi Dormers + Tall Tholos Lantern
      addLathe(mb, [
        [1.40, 0.72, 0.72],
        [1.58, 0.67, 0.67],
        [1.76, 0.53, 0.53],
        [1.89, 0.34, 0.34],
        [1.96, 0.19, 0.19],
        [1.98, 0.0, 0.0]
      ], 16, 0, 0, 6.0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        const w = (i % 2 === 0) ? 0.038 : 0.022;
        addIsoCapsule(mb, ca * 0.70, 1.42, sa * 0.70, ca * 0.54, 1.76, sa * 0.54, w, w * 0.85, 5, 5.0);
        addIsoCapsule(mb, ca * 0.54, 1.76, sa * 0.54, ca * 0.20, 1.97, sa * 0.20, w * 0.85, 0.016, 5, 5.0);
        if (i % 2 === 1) {
          addEllipsoid(mb, ca * 0.63, 1.56, sa * 0.63, 0.056, 0.056, 0.056, 6, 4, 3.0);
        }
      }
      addPrism(mb, 0, 1.96, 2.01, 0, 0.24, 0.24, 8, Math.PI / 8, 5.0);
      addPrism(mb, 0, 2.01, 2.18, 0, 0.14, 0.13, 8, 0, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.20, 2.01, 2.18, Math.sin(a) * 0.20, 0.018);
      }
      addPrism(mb, 0, 2.17, 2.22, 0, 0.24, 0.18, 8, Math.PI / 8, 5.0);

    } else if (styleIdx === 1) {
      // Cyan Spire: Art-Deco Skyscraper Civic Spire (broad cruciform base, 4 wide corner bastions, stately setback shaft & fluted spire)
      topY = 1.98;
      addPrism(mb, 0, 0.0, 0.10, 0, 1.22, 1.15, 8, Math.PI / 8, 2.0);
      addPrism(mb, 0, 0.10, 0.18, 0, 1.09, 1.05, 8, Math.PI / 8, 0.0);
      addBox(mb, 0, 0.38, 0, 1.88, 0.42, 0.88, 0.0);
      addBox(mb, 0, 0.38, 0, 0.88, 0.42, 1.88, 0.0);
      addBox(mb, 0, 0.60, 0, 1.94, 0.045, 0.94, 5.0);
      addBox(mb, 0, 0.60, 0, 0.94, 0.045, 1.94, 5.0);
      addBox(mb, 0, 0.64, 0, 1.86, 0.05, 0.86, 1.0);
      addBox(mb, 0, 0.64, 0, 0.86, 0.05, 1.86, 1.0);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const sa = Math.sin(a), ca = Math.cos(a);
        const yaw = a;
        addStaircase(mb, sa * 1.06, 0.0, 0.20, ca * 1.06, 0.42, 0.26, 5, sa, ca);
        addArchedPortal(mb, sa * 0.945, 0.16, ca * 0.945, 0.28, 0.38, 0.06, yaw);
        addColumn(mb, sa * 0.98 + 0.21 * ca, 0.16, 0.58, ca * 0.98 - 0.21 * sa, 0.030);
        addColumn(mb, sa * 0.98 - 0.21 * ca, 0.16, 0.58, ca * 0.98 + 0.21 * sa, 0.030);
        addFramedWindow(mb, sa * 0.72 + 0.445 * ca, 0.38, ca * 0.72 - 0.445 * sa, 0.18, 0.26, 0.045, yaw + Math.PI * 0.5);
        addFramedWindow(mb, sa * 0.72 - 0.445 * ca, 0.38, ca * 0.72 + 0.445 * sa, 0.18, 0.26, 0.045, yaw - Math.PI * 0.5);
        const da = a + Math.PI / 4;
        addCivicBrazier(mb, Math.sin(da) * 1.08, 0.10, Math.cos(da) * 1.08, 1.05);
        addBannerFlag(mb, sa * 0.96 + 0.32 * ca, 0.16, ca * 0.96 - 0.32 * sa, 0.54, yaw);
      }

      // Four Broad Corner Cathedral-Deco Bastion Towers with gilded vertical ribs & spirelets
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          addBox(mb, sx * 0.62, 0.44, sz * 0.62, 0.38, 0.58, 0.38, 0.0);
          addBox(mb, sx * 0.62, 0.74, sz * 0.62, 0.42, 0.04, 0.42, 5.0);
          addFramedWindow(mb, sx * 0.62, 0.46, sz * 0.815, 0.15, 0.30, 0.04, sz > 0 ? 0 : Math.PI);
          addFramedWindow(mb, sx * 0.815, 0.46, sz * 0.62, 0.15, 0.30, 0.04, sx > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          addPrism(mb, sx * 0.62, 0.76, 0.98, sz * 0.62, 0.19, 0.025, 4, Math.PI / 4, 1.0);
          addIsoCapsule(mb, sx * 0.74, 0.76, sz * 0.74, sx * 0.62, 0.98, sz * 0.62, 0.018, 0.010, 4, 5.0);
          addCivicBrazier(mb, sx * 0.88, 0.64, 0, 0.75);
        }
      }

      // Stage 1 Wider Shaft: 8 fin-buttresses, vertical speed-fins & 8 stained-glass lancets
      addPrism(mb, 0, 0.62, 1.08, 0, 0.66, 0.60, 8, Math.PI / 8, 0.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const yaw = Math.atan2(Math.cos(a), Math.sin(a));
        addRotBox(mb, Math.cos(a) * 0.64, 0.85, Math.sin(a) * 0.64, 0.07, 0.46, 0.11, yaw, 2.0);
        addRotBox(mb, Math.cos(a) * 0.69, 0.85, Math.sin(a) * 0.69, 0.024, 0.49, 0.036, yaw, 5.0);
        const wa = (i / 8) * Math.PI * 2;
        addFramedWindow(mb, Math.cos(wa) * 0.59, 0.85, Math.sin(wa) * 0.59, 0.20, 0.34, 0.05, Math.atan2(Math.cos(wa), Math.sin(wa)));
      }
      addPrism(mb, 0, 1.07, 1.12, 0, 0.70, 0.62, 8, Math.PI / 8, 5.0);
      addPrism(mb, 0, 1.12, 1.17, 0, 0.63, 0.55, 8, Math.PI / 8, 1.0);

      // Stage 2 Belfry & Celestial Sunburst Clocks + Gilded Aureole Ring
      addPrism(mb, 0, 1.16, 1.48, 0, 0.48, 0.41, 8, Math.PI / 8, 0.0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const yaw = Math.atan2(Math.cos(a), Math.sin(a));
        addFramedWindow(mb, Math.cos(a) * 0.43, 1.30, Math.sin(a) * 0.43, 0.16, 0.24, 0.045, yaw);
        const sa = a + Math.PI / 4;
        addIsoCapsule(mb, Math.cos(sa) * 0.59, 1.14, Math.sin(sa) * 0.59, Math.cos(sa) * 0.43, 1.38, Math.sin(sa) * 0.43, 0.034, 0.024, 5, 5.0);
        addPrism(mb, Math.cos(sa) * 0.45, 1.46, 1.62, Math.sin(sa) * 0.45, 0.06, 0.010, 4, Math.PI / 4, 5.0);
        addRotBox(mb, Math.cos(a) * 0.42, 1.44, Math.sin(a) * 0.42, 0.16, 0.16, 0.05, yaw, 5.0);
        addRotBox(mb, Math.cos(a) * 0.43, 1.44, Math.sin(a) * 0.43, 0.11, 0.11, 0.056, yaw, 3.0);
        addRotBox(mb, Math.cos(a) * 0.44, 1.44, Math.sin(a) * 0.44, 0.016, 0.09, 0.062, yaw, 2.0);
        addRotBox(mb, Math.cos(a) * 0.44, 1.44, Math.sin(a) * 0.44, 0.08, 0.016, 0.062, yaw, 2.0);
      }
      addPrism(mb, 0, 1.48, 1.54, 0, 0.49, 0.39, 8, Math.PI / 8, 5.0);
      for (let i = 0; i < 12; i++) {
        const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
        addIsoCapsule(mb, Math.cos(a0) * 0.53, 1.54, Math.sin(a0) * 0.53, Math.cos(a1) * 0.53, 1.54, Math.sin(a1) * 0.53, 0.018, 0.018, 4, 5.0);
      }

      // Stage 3 Crystal Crown Lantern & Stately 16-Ribbed Spire
      addPrism(mb, 0, 1.54, 1.74, 0, 0.29, 0.24, 8, Math.PI / 8, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        addColumn(mb, Math.cos(a) * 0.28, 1.54, 1.74, Math.sin(a) * 0.28, 0.022);
        addIsoCapsule(mb, Math.cos(a) * 0.27, 1.77, Math.sin(a) * 0.27, Math.cos(a) * 0.12, 1.98, Math.sin(a) * 0.12, 0.018, 0.012, 4, 5.0);
      }
      addPrism(mb, 0, 1.73, 1.77, 0, 0.33, 0.28, 8, Math.PI / 8, 5.0);
      addPrism(mb, 0, 1.77, 1.98, 0, 0.26, 0.13, 8, Math.PI / 8, 1.0);

    } else if (styleIdx === 2) {
      // Verdant Reach: Imperial Botanical Ziggurat & Concave Pagoda Sanctuary (sprawling stepped stone terrace + wide upturned pagoda roofs)
      topY = 1.86;
      addBox(mb, 0, 0.08, 0, 2.04, 0.16, 2.04, 2.0);
      addBox(mb, 0, 0.17, 0, 2.08, 0.028, 2.08, 5.0);
      addBox(mb, 0, 0.26, 0, 1.72, 0.16, 1.72, 0.0);
      addBox(mb, 0, 0.42, 0, 1.36, 0.16, 1.36, 0.0);
      addBox(mb, 0, 0.51, 0, 1.40, 0.03, 1.40, 5.0);

      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const sx = Math.sin(a), cz = Math.cos(a);
        addStaircase(mb, sx * 1.12, 0.0, 0.26, cz * 1.12, 0.40, 0.26, 5, sx, cz);
        for (let s = -1; s <= 1; s += 2) {
          addColumn(mb, sx * 1.00 + cz * s * 0.20, 0.17, 0.50, cz * 1.00 - sx * s * 0.20, 0.026);
        }
        addRotBox(mb, sx * 1.00, 0.41, cz * 1.00, 0.48, 0.03, 0.05, a, 5.0);
        addRotBox(mb, sx * 1.00, 0.47, cz * 1.00, 0.54, 0.04, 0.065, a, 7.0);
        addRotBox(mb, sx * 1.00, 0.51, cz * 1.00, 0.58, 0.024, 0.08, a, 5.0);
        addEllipsoid(mb, sx * 1.00, 0.36, cz * 1.00, 0.034, 0.040, 0.034, 6, 4, 3.0);
        addBannerFlag(mb, sx * 0.94 + cz * 0.42, 0.17, cz * 0.94 - sx * 0.42, 0.48, a);
      }
      for (let s = -1; s <= 1; s += 2) {
        addBalustrade(mb, -0.82, s * 0.84, 0.82, s * 0.84, 0.34, 8);
        addBalustrade(mb, s * 0.84, -0.82, s * 0.84, 0.82, 0.34, 8);
        addBalustrade(mb, -0.66, s * 0.68, 0.66, s * 0.68, 0.52, 7);
        addBalustrade(mb, s * 0.68, -0.66, s * 0.68, 0.66, 0.52, 7);
      }
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          addCivicBrazier(mb, sx * 0.88, 0.17, sz * 0.88, 1.05);
          addCivicBrazier(mb, sx * 0.68, 0.52, sz * 0.68, 0.85);
        }
      }

      // Broad Tier 1 Sacred Colonnaded Hall (16 columns + 4 portals + sweeping wide YELLOW Pagoda Roof #1)
      addBox(mb, 0, 0.71, 0, 0.82, 0.38, 0.82, 3.0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        addArchedPortal(mb, Math.sin(a) * 0.42, 0.52, Math.cos(a) * 0.42, 0.26, 0.32, 0.05, a);
      }
      for (let b = -1; b <= 1; b += 2) {
        addBox(mb, 0, 0.72, b * 0.42, 0.84, 0.032, 0.032, 2.0);
        addBox(mb, b * 0.42, 0.72, 0, 0.032, 0.032, 0.84, 2.0);
        addBox(mb, 0, 0.87, b * 0.62, 1.28, 0.045, 0.055, 5.0);
        addBox(mb, b * 0.62, 0.87, 0, 0.055, 0.045, 1.28, 5.0);
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.58, 0.52, 0.90, Math.sin(a) * 0.58, 0.032);
      }
      addLathe(mb, [
        [0.88, 1.32, 1.32],
        [0.95, 1.02, 1.02],
        [1.05, 0.76, 0.76],
        [1.16, 0.58, 0.58]
      ], 4, 0, 0, 7.0);
      addBox(mb, 0, 0.88, 0, 1.86, 0.04, 1.86, 5.0);
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          addIsoCapsule(mb, sx * 0.41, 1.16, sz * 0.41, sx * 0.93, 0.90, sz * 0.93, 0.030, 0.036, 5, 5.0);
          addIsoCapsule(mb, sx * 0.93, 0.90, sz * 0.93, sx * 1.01, 0.97, sz * 1.01, 0.032, 0.015, 4, 5.0);
          addPrism(mb, sx * 0.93, 0.80, 0.88, sz * 0.93, 0.038, 0.015, 6, 0, 5.0);
          addPrism(mb, sx * 0.73, 0.82, 0.88, sz * 0.73, 0.026, 0.012, 6, 0, 5.0);
        }
      }

      // Broad Tier 2 Elevated Sanctuary Veranda + Sweeping YELLOW Pagoda Roof #2
      addBox(mb, 0, 1.29, 0, 0.68, 0.28, 0.68, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.46, 1.16, 1.42, Math.sin(a) * 0.46, 0.024);
      }
      for (let i = 0; i < 4; i++) {
        const yaw = (i / 4) * Math.PI * 2;
        addFramedWindow(mb, Math.sin(yaw) * 0.345, 1.29, Math.cos(yaw) * 0.345, 0.30, 0.19, 0.04, yaw);
      }
      addLathe(mb, [
        [1.40, 0.96, 0.96],
        [1.48, 0.70, 0.70],
        [1.57, 0.48, 0.48],
        [1.64, 0.34, 0.34]
      ], 4, 0, 0, 7.0);
      addBox(mb, 0, 1.40, 0, 1.36, 0.036, 1.36, 5.0);
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          addIsoCapsule(mb, sx * 0.24, 1.64, sz * 0.24, sx * 0.68, 1.42, sz * 0.68, 0.024, 0.028, 4, 5.0);
          addIsoCapsule(mb, sx * 0.68, 1.42, sz * 0.68, sx * 0.75, 1.48, sz * 0.75, 0.024, 0.012, 4, 5.0);
          addPrism(mb, sx * 0.67, 1.34, 1.41, sz * 0.67, 0.028, 0.012, 6, 0, 5.0);
        }
      }

      // Tier 3 Celestial Crown Pagoda (YELLOW roof) + Stacked Gilded Parasol Rings
      addPrism(mb, 0, 1.64, 1.76, 0, 0.24, 0.21, 8, Math.PI / 8, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.29, 1.64, 1.76, Math.sin(a) * 0.29, 0.018);
      }
      addLathe(mb, [
        [1.75, 0.48, 0.48],
        [1.79, 0.32, 0.32],
        [1.82, 0.20, 0.20]
      ], 8, 0, 0, 7.0);
      addPrism(mb, 0, 1.82, 1.84, 0, 0.24, 0.21, 8, Math.PI / 8, 5.0);
      addPrism(mb, 0, 1.84, 1.86, 0, 0.18, 0.15, 8, Math.PI / 8, 5.0);

    } else if (styleIdx === 3) {
      // Lumen Oasis: Twin-Spire Gothic Courtyard Citadel (broad cathedral footprint, WHITE nave roof & spires)
      topY = 1.92;
      finialZ = -0.22;
      addBox(mb, 0, 0.07, 0, 2.20, 0.14, 1.66, 2.0);
      addBox(mb, 0, 0.15, 0, 2.24, 0.03, 1.70, 5.0);
      addStaircase(mb, 0, 0.0, 0.18, 0.92, 0.58, 0.26, 5, 0, 1);

      // Wide Triple-Portal West Facade (+Z) & Corner Watch-Turrets
      addArchedPortal(mb, 0, 0.16, 0.60, 0.34, 0.40, 0.07, 0);
      addArchedPortal(mb, -0.42, 0.16, 0.59, 0.20, 0.30, 0.06, 0);
      addArchedPortal(mb, 0.42, 0.16, 0.59, 0.20, 0.30, 0.06, 0);
      for (let side = -1; side <= 1; side += 2) {
        addColumn(mb, side * 0.24, 0.16, 0.60, 0.64, 0.028);
        addBox(mb, side * 0.64, 0.23, 0.58, 0.72, 0.15, 0.10, 0.0);
        addPrism(mb, side * 0.98, 0.15, 0.50, 0.64, 0.14, 0.12, 8, 0, 0.0);
        addPrism(mb, side * 0.98, 0.50, 0.70, 0.64, 0.15, 0.015, 8, 0, 5.0);
        addCivicBrazier(mb, side * 0.38, 0.16, 0.86, 0.98);
        addBannerFlag(mb, side * 0.48, 0.16, 0.72, 0.54, 0);
        addBannerFlag(mb, side * 0.98, 0.16, -0.66, 0.54, Math.PI);
      }

      // Broad Vaulted Nave (WHITE roof) + Roof Dormers + 8 Pairs of Sweeping Flying Buttresses
      addBox(mb, 0, 0.49, 0, 1.12, 0.66, 1.18, 0.0);
      addGableRoof(mb, 0, 0.82, 0, 1.22, 0.32, 1.24, true, 8.0);
      addBox(mb, 0, 1.15, 0, 0.055, 0.05, 1.22, 5.0);
      for (let zOff = -0.38; zOff <= 0.39; zOff += 0.25) {
        for (let side = -1; side <= 1; side += 2) {
          addFlyingButtress(mb, side * 0.90, 0.62, zOff, side * 0.56, 0.82, zOff, 0.048);
          addFramedWindow(mb, side * 0.565, 0.48, zOff + 0.08, 0.16, 0.30, 0.045, side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5);
          addBox(mb, side * 0.34, 0.92, zOff, 0.13, 0.12, 0.13, 2.0);
          addBox(mb, side * 0.40, 0.92, zOff, 0.035, 0.09, 0.08, 3.0);
        }
      }

      // Grander 12-Spoke Cathedral Rose Windows (+Z and -Z) + Rear Portal
      addArchedPortal(mb, 0, 0.16, -0.60, 0.32, 0.38, 0.06, Math.PI);
      for (let end = -1; end <= 1; end += 2) {
        const zFace = end * 0.60;
        addEllipsoid(mb, 0, 0.68, zFace, 0.22, 0.20, 0.04, 12, 6, 3.0);
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const na = ((k + 1) / 12) * Math.PI * 2;
          addIsoCapsule(mb, 0, 0.68, zFace + end * 0.022, Math.cos(a) * 0.21, 0.68 + Math.sin(a) * 0.19, zFace + end * 0.022, 0.012, 0.012, 4, 5.0);
          addIsoCapsule(mb, Math.cos(a) * 0.22, 0.68 + Math.sin(a) * 0.20, zFace + end * 0.022, Math.cos(na) * 0.22, 0.68 + Math.sin(na) * 0.20, zFace + end * 0.022, 0.018, 0.018, 4, 5.0);
        }
      }

      // Wide-Set Twin Gothic Bell Towers with 8 Golden Pinnacles & Tall WHITE Ribbed Spires
      for (let side = -1; side <= 1; side += 2) {
        const tx = side * 0.78;
        addBox(mb, tx, 0.74, 0.14, 0.44, 1.16, 0.44, 0.0);
        addBox(mb, tx, 0.23, 0.14, 0.50, 0.14, 0.50, 2.0);
        addBox(mb, tx, 0.90, 0.14, 0.48, 0.04, 0.48, 5.0);
        addFramedWindow(mb, tx, 1.10, 0.365, 0.18, 0.28, 0.05, 0);
        addFramedWindow(mb, tx, 1.10, -0.085, 0.18, 0.28, 0.05, Math.PI);
        addFramedWindow(mb, tx + side * 0.225, 1.10, 0.14, 0.18, 0.28, 0.05, side * Math.PI * 0.5);
        addBox(mb, tx, 0.78, 0.37, 0.16, 0.16, 0.035, 5.0);
        addBox(mb, tx, 0.78, 0.38, 0.11, 0.11, 0.035, 3.0);
        addBox(mb, tx, 1.32, 0.14, 0.50, 0.045, 0.50, 5.0);
        addPrism(mb, tx, 1.34, 1.82, 0.14, 0.33, 0.02, 4, Math.PI / 4, 8.0);
        for (let px = -1; px <= 1; px += 2) {
          for (let pz = -1; pz <= 1; pz += 2) {
            addPrism(mb, tx + px * 0.21, 1.34, 1.52, 0.14 + pz * 0.21, 0.055, 0.01, 4, Math.PI / 4, 5.0);
            addIsoCapsule(mb, tx + px * 0.19, 1.34, 0.14 + pz * 0.19, tx, 1.82, 0.14, 0.016, 0.010, 4, 5.0);
          }
        }
        addIsoCapsule(mb, tx, 1.12, 0.08, side * 0.24, 1.24, -0.22, 0.032, 0.032, 5, 5.0);
      }

      // Central Crossing Octagon & WHITE Flèche Spire (z = -0.22)
      addPrism(mb, 0, 1.00, 1.44, -0.22, 0.32, 0.28, 8, Math.PI / 8, 0.0);
      addPrism(mb, 0, 1.44, 1.66, -0.22, 0.27, 0.27, 8, Math.PI / 8, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.30, 1.44, 1.66, -0.22 + Math.sin(a) * 0.30, 0.022);
        addIsoCapsule(mb, Math.cos(a) * 0.31, 1.69, -0.22 + Math.sin(a) * 0.31, Math.cos(a) * 0.12, 1.92, -0.22 + Math.sin(a) * 0.12, 0.018, 0.012, 4, 5.0);
      }
      addPrism(mb, 0, 1.65, 1.69, -0.22, 0.33, 0.32, 8, Math.PI / 8, 5.0);
      addPrism(mb, 0, 1.69, 1.92, -0.22, 0.29, 0.12, 8, Math.PI / 8, 8.0);

    } else if (styleIdx === 4) {
      // Vesper Crossing: Grand Domed Basilica & Four Minarets (wide plaza, taller majestic silhouette, YELLOW roofs & domes)
      topY = 2.24;
      addBox(mb, 0, 0.07, 0, 2.22, 0.14, 1.78, 2.0);
      addBox(mb, 0, 0.15, 0, 2.26, 0.03, 1.82, 5.0);
      addStaircase(mb, 0, 0.0, 0.18, 0.98, 0.62, 0.26, 5, 0, 1);
      addBalustrade(mb, -1.06, 0.86, -0.36, 0.86, 0.15, 7);
      addBalustrade(mb, 0.36, 0.86, 1.06, 0.86, 0.15, 7);
      for (let side = -1; side <= 1; side += 2) {
        addCivicBrazier(mb, side * 0.44, 0.15, 0.96, 1.02);
        addCivicBrazier(mb, side * 1.02, 0.15, -0.82, 1.02);
        addBannerFlag(mb, side * 0.60, 0.15, 0.88, 0.58, 0);
      }
      // Forecourt 6-Column Sacred Fountain Pavilion with gilded dome
      addPrism(mb, 0, 0.15, 0.21, 1.14, 0.18, 0.18, 6, 0, 2.0);
      addEllipsoid(mb, 0, 0.23, 1.14, 0.095, 0.035, 0.095, 8, 4, 3.0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.15, 0.21, 0.37, 1.14 + Math.sin(a) * 0.15, 0.015);
      }
      addPrism(mb, 0, 0.37, 0.43, 1.14, 0.18, 0.02, 6, 0, 5.0);

      // Broad Taller Vaulted Basilica Nave & Cascading YELLOW Half-Dome Apses
      addBox(mb, 0, 0.45, 0, 1.44, 0.61, 1.26, 0.0);
      addGableRoof(mb, 0, 0.76, 0, 1.50, 0.18, 1.30, false, 7.0);
      for (let side = -1; side <= 1; side += 2) {
        addPrism(mb, side * 0.76, 0.15, 0.56, 0, 0.42, 0.40, 12, 0, 0.0);
        addLathe(mb, [
          [0.56, 0.42, 0.42],
          [0.72, 0.33, 0.33],
          [0.84, 0.15, 0.15],
          [0.88, 0.0, 0.0]
        ], 12, side * 0.76, 0, 7.0);
        addFramedWindow(mb, side * 1.16, 0.37, 0, 0.15, 0.26, 0.05, side * Math.PI * 0.5);
        addFramedWindow(mb, side * 0.80, 0.37, 0.37, 0.13, 0.24, 0.045, 0.3 * side);
      }

      // 6-Column Entrance Narthex (+Z) crowned by 3 miniature YELLOW porch domes
      for (let k = 0; k < 6; k++) {
        addColumn(mb, -0.46 + k * 0.184, 0.15, 0.66, 0.74, 0.034);
      }
      addBox(mb, 0, 0.68, 0.70, 1.04, 0.045, 0.18, 5.0);
      for (let d = -1; d <= 1; d++) {
        addLathe(mb, [
          [0.70, d === 0 ? 0.19 : 0.14, d === 0 ? 0.19 : 0.14],
          [0.78, d === 0 ? 0.14 : 0.10, d === 0 ? 0.14 : 0.10],
          [0.83, 0.0, 0.0]
        ], 10, d * 0.32, 0.70, 7.0);
      }
      addArchedPortal(mb, 0, 0.15, 0.64, 0.28, 0.44, 0.055, 0);
      addFramedWindow(mb, -0.32, 0.40, 0.64, 0.16, 0.30, 0.045, 0);
      addFramedWindow(mb, 0.32, 0.40, 0.64, 0.16, 0.30, 0.045, 0);
      addArchedPortal(mb, 0, 0.15, -0.64, 0.28, 0.42, 0.055, Math.PI);

      // Tall 16-Window Sanctuary Drum + Detached Pilasters + Soaring 16-Ribbed YELLOW Grand Dome + Jewel Lantern
      addPrism(mb, 0, 0.80, 1.30, 0, 0.64, 0.62, 16, 0, 0.0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.67, 0.80, 1.28, Math.sin(a) * 0.67, 0.024);
        const wa = a + Math.PI / 16;
        addFramedWindow(mb, Math.cos(wa) * 0.62, 1.05, Math.sin(wa) * 0.62, 0.12, 0.26, 0.045, Math.atan2(Math.cos(wa), Math.sin(wa)));
      }
      addPrism(mb, 0, 1.27, 1.32, 0, 0.69, 0.69, 16, 0, 5.0);
      addLathe(mb, [
        [1.28, 0.65, 0.65],
        [1.48, 0.71, 0.71],
        [1.70, 0.56, 0.56],
        [1.86, 0.32, 0.32],
        [1.95, 0.17, 0.17],
        [1.98, 0.0, 0.0]
      ], 16, 0, 0, 7.0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        addIsoCapsule(mb, ca * 0.70, 1.46, sa * 0.70, ca * 0.56, 1.70, sa * 0.56, 0.028, 0.022, 4, 5.0);
        addIsoCapsule(mb, ca * 0.56, 1.70, sa * 0.56, ca * 0.18, 1.95, sa * 0.18, 0.022, 0.015, 4, 5.0);
      }
      addPrism(mb, 0, 1.96, 2.20, 0, 0.20, 0.15, 8, 0, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.21, 1.96, 2.20, Math.sin(a) * 0.21, 0.018);
      }
      addPrism(mb, 0, 2.18, 2.24, 0, 0.23, 0.18, 8, 0, 5.0);

      // Four Taller Sculpted 8-Sided Minarets framing the wide courtyard corners
      const mCoords = [
        [-0.90, -0.64, 1.74, 2.18, 3],
        [0.90, -0.64, 1.74, 2.18, 3],
        [-0.90, 0.64, 1.44, 1.84, 2],
        [0.90, 0.64, 1.44, 1.84, 2]
      ];
      for (let m = 0; m < mCoords.length; m++) {
        const [mx, mz, yShaft, yCap, balCount] = mCoords[m];
        addBox(mb, mx, 0.24, mz, 0.30, 0.20, 0.30, 2.0);
        addPrism(mb, mx, 0.34, yShaft, mz, 0.155, 0.115, 8, Math.PI / 8, 0.0);
        for (let b = 0; b < balCount; b++) {
          const by = yShaft - 0.12 - b * 0.34;
          addPrism(mb, mx, by, by + 0.05, mz, 0.19, 0.19, 8, Math.PI / 8, 5.0);
        }
        addPrism(mb, mx, yShaft, yShaft + 0.18, mz, 0.135, 0.135, 8, Math.PI / 8, 3.0);
        addPrism(mb, mx, yShaft + 0.18, yCap, mz, 0.145, 0.014, 8, Math.PI / 8, 5.0);
      }

    } else {
      // Helios Harbor: Grand Maritime Forum & Pharos Lighthouse (wide harbor acropolis, colonnaded temple & wings, broad 3-tier Pharos tower)
      topY = 1.94;
      finialZ = -0.32;
      addBox(mb, 0, 0.07, 0, 2.24, 0.14, 1.74, 2.0);
      addBox(mb, 0, 0.15, 0, 2.28, 0.03, 1.78, 5.0);
      addStaircase(mb, 0, 0.0, 0.18, 0.96, 0.72, 0.26, 5, 0, 1);
      addBalustrade(mb, -1.08, 0.84, -0.40, 0.84, 0.15, 7);
      addBalustrade(mb, 0.40, 0.84, 1.08, 0.84, 0.15, 7);
      for (let side = -1; side <= 1; side += 2) {
        addCivicBrazier(mb, side * 0.46, 0.15, 0.98, 1.05);
        addCivicBrazier(mb, side * 1.02, 0.15, -0.78, 0.98);
        addBannerFlag(mb, side * 0.60, 0.15, 0.88, 0.56, 0);
      }

      // Wide Colonnaded Side Harbor Wings with Hipped Gilded Roofs
      for (let side = -1; side <= 1; side += 2) {
        addBox(mb, side * 0.78, 0.35, 0.24, 0.56, 0.40, 0.78, 0.0);
        addFramedWindow(mb, side * 0.78, 0.36, 0.635, 0.22, 0.24, 0.045, 0);
        addFramedWindow(mb, side * 1.065, 0.36, 0.24, 0.24, 0.24, 0.045, side * Math.PI * 0.5);
        addColumn(mb, side * 1.05, 0.15, 0.55, 0.60, 0.026);
        addColumn(mb, side * 1.05, 0.15, 0.55, -0.12, 0.026);
        addPrism(mb, side * 0.78, 0.55, 0.74, 0.24, 0.52, 0.12, 4, Math.PI / 4, 1.0);
        addPrism(mb, side * 0.78, 0.72, 0.79, 0.24, 0.13, 0.02, 4, Math.PI / 4, 5.0);
      }

      // Broad 6-Column Hexastyle Classical Temple Forum (+Z front)
      addBox(mb, 0, 0.42, 0.34, 1.04, 0.52, 0.72, 0.0);
      addArchedPortal(mb, 0, 0.15, 0.70, 0.34, 0.42, 0.06, 0);
      for (let k = 0; k < 6; k++) {
        addColumn(mb, -0.475 + k * 0.19, 0.15, 0.68, 0.76, 0.034);
      }
      addBox(mb, 0, 0.71, 0.54, 1.14, 0.05, 0.52, 5.0);
      addGableRoof(mb, 0, 0.74, 0.52, 1.18, 0.22, 0.58, true, 1.0);
      addEllipsoid(mb, 0, 0.83, 0.81, 0.055, 0.055, 0.028, 8, 5, 5.0);
      addPrism(mb, 0, 0.96, 1.07, 0.78, 0.04, 0.01, 6, 0, 5.0);

      // Broad 3-Tier Alexandrian Pharos Lighthouse (z = -0.32)
      const lz = -0.32;
      addBox(mb, 0, 0.49, lz, 1.00, 0.68, 0.90, 0.0);
      addBox(mb, 0, 0.84, lz, 1.06, 0.045, 0.96, 5.0);
      addBox(mb, 0, 0.89, lz, 1.02, 0.05, 0.92, 1.0);
      addArchedPortal(mb, 0, 0.15, lz - 0.45, 0.30, 0.40, 0.055, Math.PI);
      addFramedWindow(mb, -0.505, 0.52, lz, 0.22, 0.28, 0.045, -Math.PI * 0.5);
      addFramedWindow(mb, 0.505, 0.52, lz, 0.22, 0.28, 0.045, Math.PI * 0.5);
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sz = -1; sz <= 1; sz += 2) {
          addPrism(mb, sx * 0.46, 0.89, 1.10, lz + sz * 0.42, 0.08, 0.014, 4, Math.PI / 4, 5.0);
        }
      }

      // Tier 2 Broad Octagonal Gallery Shaft with 8 columns, 8 lancets & balustrade balcony
      addPrism(mb, 0, 0.92, 1.42, lz, 0.46, 0.36, 8, Math.PI / 8, 0.0);
      addPrism(mb, 0, 1.12, 1.19, lz, 0.45, 0.43, 8, Math.PI / 8, 1.0);
      addPrism(mb, 0, 1.28, 1.33, lz, 0.42, 0.42, 8, Math.PI / 8, 5.0);
      addPrism(mb, 0, 1.40, 1.46, lz, 0.48, 0.48, 8, Math.PI / 8, 2.0);
      addPrism(mb, 0, 1.46, 1.50, lz, 0.50, 0.50, 8, Math.PI / 8, 5.0);
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
        const na = Math.PI / 8 + ((i + 1) / 8) * Math.PI * 2;
        addColumn(mb, Math.cos(a) * 0.44, 0.92, 1.40, lz + Math.sin(a) * 0.44, 0.024);
        const wa = (i / 8) * Math.PI * 2;
        addFramedWindow(mb, Math.cos(wa) * 0.38, 1.24, lz + Math.sin(wa) * 0.38, 0.14, 0.22, 0.04, Math.atan2(Math.cos(wa), Math.sin(wa)));
        addBalustrade(mb, Math.cos(a) * 0.48, lz + Math.sin(a) * 0.48, Math.cos(na) * 0.48, lz + Math.sin(na) * 0.48, 1.50, 2);
      }

      // Tier 3 Radiant Fresnel Celestial Lantern + Astronomical Rings + Ribbed Dome Cap
      addPrism(mb, 0, 1.50, 1.78, lz, 0.32, 0.30, 8, 0, 3.0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const na = ((i + 1) / 8) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        addColumn(mb, ca * 0.35, 1.50, 1.78, lz + sa * 0.35, 0.024);
        addIsoCapsule(mb, ca * 0.38, 1.64, lz + sa * 0.38, Math.cos(na) * 0.38, 1.64, lz + Math.sin(na) * 0.38, 0.016, 0.016, 4, 5.0);
        addIsoCapsule(mb, ca * 0.36, 1.81, lz + sa * 0.36, ca * 0.15, 1.93, lz + sa * 0.15, 0.018, 0.012, 4, 5.0);
      }
      addPrism(mb, 0, 1.77, 1.81, lz, 0.40, 0.38, 8, Math.PI / 8, 5.0);
      addLathe(mb, [
        [1.80, 0.37, 0.37],
        [1.87, 0.29, 0.29],
        [1.92, 0.16, 0.16],
        [1.94, 0.0, 0.0]
      ], 12, 0, lz, 1.0);
    }

    // Pack a small cloth grid into the existing draw. Material 10..15 uses
    // the normal slot for UVs and derives its normal after wind deformation.
    const mastTop = topY + 0.70;
    addPrism(mb,0,topY-0.10,mastTop,finialZ,0.018,0.011,8,0,5.0);
    addPrism(mb,0,mastTop-0.025,mastTop,finialZ,0.028,0.038,8,0,5.0);
    const cols = 20, rows = 6;
    for (let j=0;j<=rows;j++) {
      for (let i=0;i<=cols;i++) {
        const u = i/cols, v = j/rows;
        const k = pushMeshVert(mb,u*0.76,mastTop-0.53+v*0.46,finialZ,u,v,1,10+styleIdx);
        if (i && j) mb.indices.push(k-cols-2,k-cols-1,k,k-cols-2,k,k-1);
      }
    }
    const res = finalizeMesh(mb);
    res.topY = mastTop;
    res.finialZ = finialZ;
    return res;
  }

  function buildFaithFinialGeometry(iconKey) {
    const mb = createMeshBuilder();
    // Stepped 2-tier chalice pedestal shared by all 5 sacred crowns
    addPrism(mb, 0, 0.0, 0.16, 0, 0.36, 0.26, 8, Math.PI / 8, 2.0);
    addPrism(mb, 0, 0.16, 0.30, 0, 0.24, 0.18, 8, Math.PI / 8, 5.0);

    if (iconKey === "solari") {
      // Radiant sun orb + gilded aureole halo ring + 12 alternating solar rays
      addEllipsoid(mb, 0, 0.96, 0, 0.30, 0.30, 0.30, 12, 8, 4.0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const na = ((i + 1) / 12) * Math.PI * 2;
        const rIn = 0.22;
        const rOut = (i % 2 === 0) ? 0.94 : 0.72;
        addIsoCapsule(mb, Math.cos(a) * rIn, 0.96 + Math.sin(a) * rIn, 0, Math.cos(a) * rOut, 0.96 + Math.sin(a) * rOut, 0, 0.075, 0.020, 6, 4.0);
        addIsoCapsule(mb, Math.cos(a) * 0.50, 0.96 + Math.sin(a) * 0.50, 0, Math.cos(na) * 0.50, 0.96 + Math.sin(na) * 0.50, 0, 0.032, 0.032, 4, 5.0);
      }
      addPrism(mb, 0, 0.28, 0.68, 0, 0.13, 0.09, 8, 0, 5.0);
    } else if (iconKey === "aetheri") {
      // Faceted 4-point star spire + tilted diamond aureole + 4 diagonal starlight rays
      addIsoCapsule(mb, 0, 0.26, 0, 0, 1.80, 0, 0.20, 0.025, 4, 4.0);
      addIsoCapsule(mb, -0.80, 0.98, 0, 0.80, 0.98, 0, 0.042, 0.042, 4, 4.0);
      addPrism(mb, 0, 0.78, 0.98, 0, 0.36, 0.05, 4, 0, 4.0);
      addPrism(mb, 0, 0.98, 1.18, 0, 0.05, 0.36, 4, 0, 4.0);
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
        addIsoCapsule(mb, 0, 0.98, 0, Math.cos(a) * 0.56, 0.98 + Math.sin(a) * 0.56, 0, 0.038, 0.014, 4, 5.0);
      }
      for (let i = 0; i < 8; i++) {
        const a0 = (i / 8) * Math.PI * 2, a1 = ((i + 1) / 8) * Math.PI * 2;
        addIsoCapsule(mb, Math.cos(a0) * 0.58, 0.98, Math.sin(a0) * 0.58, Math.cos(a1) * 0.58, 0.98, Math.sin(a1) * 0.58, 0.030, 0.030, 4, 5.0);
      }
    } else if (iconKey === "verdant") {
      // 6-petal double-tier botanical lotus-and-sprout crown around luminous seed-orb
      addIsoCapsule(mb, 0, 0.28, 0, 0, 1.62, 0, 0.13, 0.035, 6, 4.0);
      addEllipsoid(mb, 0, 1.10, 0, 0.18, 0.24, 0.18, 8, 6, 4.0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addIsoCapsule(mb, Math.cos(a) * 0.10, 0.56, Math.sin(a) * 0.10, Math.cos(a) * 0.66, 1.06, Math.sin(a) * 0.66, 0.13, 0.032, 6, i % 2 === 0 ? 4.0 : 5.0);
      }
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 3 + (i / 3) * Math.PI * 2;
        addIsoCapsule(mb, Math.cos(a) * 0.08, 0.86, Math.sin(a) * 0.08, Math.cos(a) * 0.44, 1.42, Math.sin(a) * 0.44, 0.10, 0.028, 6, 4.0);
      }
    } else if (iconKey === "vesper") {
      // Sculpted 12-segment crescent moon cradling a gleaming 6-ray star jewel inside its arc
      addPrism(mb, 0, 0.28, 0.46, 0, 0.12, 0.09, 8, 0, 5.0);
      const segs = 12;
      const startA = -Math.PI * 0.68;
      const endA = Math.PI * 0.68;
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs, t1 = (i + 1) / segs;
        const a0 = startA + (endA - startA) * t0;
        const a1 = startA + (endA - startA) * t1;
        const w0 = Math.sin(t0 * Math.PI) * 0.17 + 0.032;
        const w1 = Math.sin(t1 * Math.PI) * 0.17 + 0.032;
        addIsoCapsule(mb, Math.sin(a0) * 0.58 - 0.12, 0.98 + Math.cos(a0) * -0.58, 0, Math.sin(a1) * 0.58 - 0.12, 0.98 + Math.cos(a1) * -0.58, 0, w0, w1, 6, 4.0);
      }
      // Star jewel cradled within crescent curve
      addEllipsoid(mb, 0.26, 0.98, 0, 0.12, 0.12, 0.12, 8, 5, 5.0);
      for (let k = 0; k < 6; k++) {
        const ka = (k / 6) * Math.PI * 2;
        addIsoCapsule(mb, 0.26, 0.98, 0, 0.26 + Math.cos(ka) * 0.25, 0.98 + Math.sin(ka) * 0.25, 0, 0.032, 0.010, 4, 4.0);
      }
    } else {
      // Celestial 3-ring armillary sphere orbiting radiant compass core
      addPrism(mb, 0, 0.28, 0.46, 0, 0.12, 0.09, 8, 0, 5.0);
      addEllipsoid(mb, 0, 0.98, 0, 0.22, 0.22, 0.22, 10, 6, 4.0);
      const ringSegs = 12;
      const rRing = 0.60;
      for (let ringIdx = 0; ringIdx < 3; ringIdx++) {
        const tilt = ringIdx === 0 ? 0.44 : ringIdx === 1 ? -0.44 : 1.57;
        const ct = Math.cos(tilt), st = Math.sin(tilt);
        for (let i = 0; i < ringSegs; i++) {
          const a0 = (i / ringSegs) * Math.PI * 2;
          const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
          const x0 = Math.cos(a0) * rRing, y0r = Math.sin(a0) * rRing;
          const x1 = Math.cos(a1) * rRing, y1r = Math.sin(a1) * rRing;
          addIsoCapsule(mb, x0, 0.98 + y0r * ct, y0r * st, x1, 0.98 + y1r * ct, y1r * st, 0.044, 0.044, 5, ringIdx === 2 ? 5.0 : 4.0);
        }
      }
    }

    return finalizeMesh(mb);
  }

  // Stable per-person appearance seed in [0, 1) derived from the citizen id
  function lookSeedFor(id) {
    return (Math.imul((id | 0) + 1, 2654435761) >>> 0) / 4294967296;
  }

  // Part tens select the animation joint. Units select the surface in FIG_FS.
  // A continuous scalp surface. The first ring turns inward under the hairline.
  function addFittedHair(mb, female) {
    const count = 48;
    const base = mb.verts.length / 7;
    function point(a, row) {
      const x = Math.sin(a), z = Math.cos(a);
      const front = Math.max(0,z);
      const part = Math.exp(-75*(x-0.42)**2)*front;
      const temple = Math.exp(-90*(z-0.27)**2);
      const line = 0.872 + 0.055*z - 0.036*temple
        + 0.013*part + front*(female ? 0.031 : 0.014)*Math.sin(3*a);
      const radius = 0.442 - Math.max(0,line-0.90)*0.77 - 0.031*Math.max(0,-z);
      const rings = [[line+0.006,radius-0.077],[line,radius-0.01],
        [line+0.009,radius],[0.949+0.19*(line-0.94),0.432],
        [0.974,0.389],[1.002,0.298],[1.018,0.166],[1.023,0]];
      const [y,r] = rings[row];
      const wave = female ? 0 : 0.009 * front * Math.cos(15*a - row*0.72);
      const groove = row >= 3 && row < 7 ? part*0.032 + wave : 0;
      return [x*r,y-groove*0.32,z*(r-groove)*0.98];
    }
    for (let j=0;j<=7;j++) {
      for (let i=0;i<count;i++) {
        const angle = i*2*Math.PI/count;
        const p = point(angle,j);
        const diff = (a,b) => a.map((v,k)=>v-b[k]);
        const u = diff(point(angle+0.06,j),point(angle-0.06,j));
        const v = diff(point(angle,Math.min(7,j+1)),point(angle,Math.max(0,j-1)));
        const n = j===7 ? [0,1,0] : [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
        const len = Math.hypot(...n) || 1;
        pushMeshVert(mb,...p,...n.map(c=>c/len),5);
        if (j===7) continue;
        const a=base+j*count+i, b=base+j*count+(i+1)%count;
        mb.indices.push(a,b,a+count);
        if (j<6) mb.indices.push(b,b+count,a+count);
      }
    }
  }

  function buildCitizen(female) {
    const mb = createMeshBuilder();
    const oval = (...args) => addEllipsoid(mb, ...args);
    const profile = (rings, part, n = 12) => addLathe(mb, rings, n, 0, 0, part);
    const shoulder = female ? 0.408 : 0.51;
    for (const side of [-1, 1]) {
      const leg = side < 0 ? 10 : 20;
      const arm = leg + 20;
      const x = side * (female ? 0.19 : 0.226);
      // Offset each cross section along the limb, retaining a continuous bend.
      function limb(rings, part) {
        const start = mb.verts.length;
        addLathe(mb,rings,8,0,0,part);
        rings.forEach(([, , ,cx,cz], row) => {
          for (let i=0;i<=8;i++) {
            const k=start+7*(row*9+i);
            mb.verts[k]+=cx;
            mb.verts[k+2]+=cz;
          }
        });
      }
      limb([
        [0.04,0,0,x,0],[0.04,0.125,0.14,x,0],[0.09,0.119,0.136,x,-0.01],
        [0.149,0.152,0.168,x,-0.014],[0.192,0.133,0.138,x,0.027],
        [0.215,0.146,0.157,x,0.048],[0.237,0.145,0.159,x,0.028],
        [0.335,0.187,0.214,x,0],[0.42,0.192,0.23,x,0],[0.42,0,0,x,0]
      ],leg+2);
      oval(x,0.041,0.073,0.167,0.041,0.246,8,4,leg + 3);
      oval(x,0.019,0.073,0.171,0.018,0.25,8,3,leg + 4);
      const sx = side * shoulder;
      const upper = female ? 0.142 : 0.175;
      const elbow = sx*1.22;
      const wrist = sx*1.15;
      limb([
        [0.39,0,0,wrist,0.149],[0.395,0.093,0.1,wrist,0.149],
        [0.455,0.12,0.13,sx*1.21,0.042],[0.48,0.105,0.114,elbow,0.003],
        [0.495,0.116,0.127,elbow,-0.022],[0.517,0.115,0.119,sx*1.19,-0.016],
        [0.59,upper,upper,sx*1.05,0],[0.625,upper,upper,sx,0],
        [0.653,upper*0.78,upper*0.78,sx*0.96,0],[0.67,0,0,sx*0.9,0]
      ],arm);
      oval(wrist,0.40,0.143,0.114,0.019,0.125,8,4,arm+4);
      oval(wrist,0.363,0.184,0.097,0.047,0.115,8,4,arm+1);
      oval(side*0.411,0.842,0.018,0.078,0.037,0.082,7,4,1);
    }
    profile([[0.36,0,0],[0.38,0.403,0.27],[0.435,0.425,0.3],[0.435,0,0]],2);
    if (female) {
      profile([[0.204,0,0],[0.204,0.64,0.51],[0.235,0.63,0.50],
        [0.36,0.51,0.39],[0.44,0.42,0.32],[0.47,0.342,0.27],[0.47,0,0]],6,16);
      profile([[0.39,0,0],[0.39,0.452,0.34],[0.48,0.336,0.265],
        [0.515,0.342,0.277],[0.596,0.438,0.365],[0.643,0.422,0.326],
        [0.682,0.306,0.231],[0.701,0,0]],0);
      profile([[0.463,0,0],[0.463,0.375,0.30],[0.492,0.356,0.286],[0.492,0,0]],4);
    } else profile([[0.396,0,0],[0.396,0.456,0.333],[0.42,0.467,0.347],
      [0.51,0.459,0.32],[0.603,shoulder,0.37],
      [0.65,shoulder,0.327],[0.686,0.34,0.257],[0.699,0.18,0.18],[0.7,0,0]],0);
    oval(0,0.717,0,0.182,0.08,0.185,10,4,1);
    profile([[0.661,0,0],[0.68,0.322,0.304],[0.704,0.297,0.269],
      [0.715,0.216,0.214],[0.704,0,0]],4);
    // Broad cheek planes, tucked chin and rounded forehead.
    profile([[0.733,0,0],[0.744,female ? 0.163 : 0.207,0.239],[0.774,female ? 0.291 : 0.335,0.342],
      [0.824,0.409,0.402],[0.896,0.418,0.404],[0.953,0.36,0.349],
      [0.993,0.208,0.21],[1.003,0,0]],1.25,16);
    oval(0,0.822,0.397,0.048,0.014,0.045,7,4,1);
    addFittedHair(mb, female);
    if (female) {
      oval(0,0.833,-0.278,0.435,0.109,0.194,12,6,5);
      for (const side of [-1,1]) {
        oval(side*0.393,0.85,0.066,0.072,0.107,0.154,9,6,5);
        oval(side*0.401,0.793,0.209,0.037,0.014,0.037,8,4,4);
      }
      oval(0,0.993,-0.278,0.154,0.024,0.142,10,4,4);
      oval(0,1.016,-0.303,0.174,0.052,0.161,10,6,5);
    }
    return finalizeMesh(mb);
  }

  function buildMaleFigurineGeometry() { return buildCitizen(false); }
  function buildFemaleFigurineGeometry() { return buildCitizen(true); }

  // Retain a readable stride and skirt silhouette at map scale.
  function buildDistantCitizen() {
    const mb = createMeshBuilder();
    for (const side of [-1, 1]) {
      addLathe(mb, [[0,0,0],[0.04,0.16,0.18],[0.42,0.20,0.22]],
        3,side*0.19,0,side < 0 ? 12 : 22);
    }
    addLathe(mb, [[0.205,0.65,0.52],[0.43,0.45,0.35]],4,0,0,6);
    addLathe(mb, [[0.36,0,0],[0.37,0.56,0.41],[0.65,0.64,0.42],
      [0.725,0.28,0.25],[0.725,0,0]],4,0,0,0);
    addEllipsoid(mb,0,0.864,0,0.43,0.15,0.43,4,2,1);
    return finalizeMesh(mb);
  }

  function buildShadowFigurineGeometry(isFemale) {
    const mb = createMeshBuilder();
    const shoulder = isFemale ? 0.408 : 0.51;
    for (const side of [-1, 1]) {
      const x = side * (isFemale ? 0.19 : 0.226);
      addCapsule(mb, x,0.02,0, x,0.41,0, 0.14,0.185,4, side < 0 ? 12 : 22);
      const sx = side * shoulder;
      addCapsule(mb, sx,0.62,0, sx*1.16,0.36,0.08, 0.17,0.10,4, side < 0 ? 30 : 40);
    }
    addLathe(mb, [
      [0.38,0,0], [0.38,0.45,0.31], [0.625,shoulder,0.35],
      [0.72,0.18,0.18], [0.72,0,0]
    ], 6,0,0,0);
    if (isFemale) {
      addLathe(mb, [[0.204,0,0],[0.204,0.64,0.51],[0.47,0.35,0.27],[0.47,0,0]],8,0,0,6);
      addEllipsoid(mb,0,1.016,-0.303,0.174,0.052,0.161,6,4,5);
      addEllipsoid(mb,0,0.82,-0.19,0.51,0.15,0.36,7,4,5);
    }
    addEllipsoid(mb, 0,0.865,0, 0.425,0.137,0.42, 7,4,1);
    addEllipsoid(mb, 0,0.946,-0.066, 0.46,0.092,0.46, 7,3,2);
    return finalizeMesh(mb);
  }

  function buildHeartGeometry() {
    const mb = createMeshBuilder();
    const segU = 32;
    const segV = 12;
    const cols = segU + 1;
    const cx = 0.0;
    const cy = 0.56;

    for (let iv = 0; iv <= segV; iv++) {
      const phi = (iv / segV) * Math.PI;
      const lat = Math.sin(phi);
      const pz = Math.cos(phi) * 0.44;
      for (let iu = 0; iu <= segU; iu++) {
        const u = (iu / segU) * Math.PI * 2;
        const su = Math.sin(u);
        const hx = su * su * su * 0.95;
        const rawY = 13 * Math.cos(u) - 5 * Math.cos(2 * u) - 2 * Math.cos(3 * u) - Math.cos(4 * u);
        const hy = (rawY + 17) / 29;
        const px = cx + (hx - cx) * lat;
        const py = cy + (hy - cy) * lat;
        pushMeshVert(mb, px, py, pz, 0, 0, 0, 0.0);
      }
    }

    const triList = [];
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * cols + iu;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        if (iv > 0) triList.push([a, c, b]);
        if (iv < segV - 1) triList.push([b, c, d]);
      }
    }

    const verts = mb.verts;
    for (let t = 0; t < triList.length; t++) {
      const [i0, i1, i2] = triList[t];
      const o0 = i0 * 7, o1 = i1 * 7, o2 = i2 * 7;
      const e1x = verts[o1] - verts[o0], e1y = verts[o1 + 1] - verts[o0 + 1], e1z = verts[o1 + 2] - verts[o0 + 2];
      const e2x = verts[o2] - verts[o0], e2y = verts[o2 + 1] - verts[o0 + 1], e2z = verts[o2 + 2] - verts[o0 + 2];
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const mx = (verts[o0] + verts[o1] + verts[o2]) / 3 - cx;
      const my = (verts[o0 + 1] + verts[o1 + 1] + verts[o2 + 1]) / 3 - cy;
      const mz = (verts[o0 + 2] + verts[o1 + 2] + verts[o2 + 2]) / 3;
      if (nx * mx + ny * my + nz * mz < 0) {
        nx = -nx; ny = -ny; nz = -nz;
      }
      verts[o0 + 3] += nx; verts[o0 + 4] += ny; verts[o0 + 5] += nz;
      verts[o1 + 3] += nx; verts[o1 + 4] += ny; verts[o1 + 5] += nz;
      verts[o2 + 3] += nx; verts[o2 + 4] += ny; verts[o2 + 5] += nz;
      mb.indices.push(i0, i1, i2);
    }

    const vertCount = verts.length / 7;
    for (let v = 0; v < vertCount; v++) {
      const o = v * 7;
      const nl = Math.hypot(verts[o + 3], verts[o + 4], verts[o + 5]);
      if (nl > 1e-6) {
        verts[o + 3] /= nl;
        verts[o + 4] /= nl;
        verts[o + 5] /= nl;
      } else {
        verts[o + 3] = 0;
        verts[o + 4] = 0;
        verts[o + 5] = verts[o + 2] >= 0 ? 1 : -1;
      }
    }
    return finalizeMesh(mb);
  }

  function buildTributeOrbGeometry() {
    const mb = createMeshBuilder();
    const seg = 8;
    const rings = [
      [0.0, 0.0, 0.0],
      [0.24, 0.42, 0.42],
      [0.52, 0.62, 0.62],
      [0.78, 0.44, 0.44],
      [1.0, 0.0, 0.0]
    ];
    addLathe(mb, rings, seg, 0, 0, 0.0);
    return finalizeMesh(mb);
  }

  function buildTributeRingGeometry() {
    const mb = createMeshBuilder();
    const radSeg = 28;
    const tubeSeg = 8;
    const majorR = 1.0;
    const tubeR = 0.085;
    const cols = tubeSeg + 1;
    for (let i = 0; i <= radSeg; i++) {
      const u = (i / radSeg) * Math.PI * 2;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j <= tubeSeg; j++) {
        const v = (j / tubeSeg) * Math.PI * 2;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rr = majorR + tubeR * cv;
        pushMeshVert(mb, rr * cu, tubeR * sv, rr * su, cv * cu, sv, cv * su, 0.0);
      }
    }
    for (let i = 0; i < radSeg; i++) {
      for (let j = 0; j < tubeSeg; j++) {
        const a = i * cols + j;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        mb.indices.push(a, c, b, b, c, d);
      }
    }
    return finalizeMesh(mb);
  }

  function buildPlateGeometry(simOrW, maybeD) {
    const hasSim = simOrW && typeof simOrW === "object";
    const W = hasSim ? simOrW.worldW : simOrW;
    const D = hasSim ? simOrW.worldD : maybeD;
    const cols = hasSim && simOrW.terrainCols ? simOrW.terrainCols : 215;
    const rows = hasSim && simOrW.terrainRows ? simOrW.terrainRows : 151;
    const grid = hasSim && simOrW.terrainGrid ? simOrW.terrainGrid : null;
    const H = -68;
    const dx = W / (cols - 1);
    const dz = D / (rows - 1);
    const verts = [];
    const indices = [];

    const hAt = (cx, rz) => {
      if (!grid) return 0;
      const cc = cx < 0 ? 0 : cx >= cols ? cols - 1 : cx;
      const rr = rz < 0 ? 0 : rz >= rows ? rows - 1 : rz;
      return grid[rr * cols + cc];
    };
    const pushV = (x, y, z, nx, ny, nz) => {
      const idx = verts.length / 6;
      verts.push(x, y, z, nx, ny, nz);
      return idx;
    };

    // Subdivided topographic surface mesh
    for (let rz = 0; rz < rows; rz++) {
      const z = (rz / (rows - 1)) * D;
      const sz = (rz === 0 || rz === rows - 1) ? dz : 2 * dz;
      for (let cx = 0; cx < cols; cx++) {
        const x = (cx / (cols - 1)) * W;
        const sx = (cx === 0 || cx === cols - 1) ? dx : 2 * dx;
        const y = hAt(cx, rz);
        const nx = (hAt(cx - 1, rz) - hAt(cx + 1, rz)) / sx;
        const ny = 1.0;
        const nz = (hAt(cx, rz - 1) - hAt(cx, rz + 1)) / sz;
        const nl = Math.hypot(nx, ny, nz) || 1;
        pushV(x, y, z, nx / nl, ny / nl, nz / nl);
      }
    }
    for (let rz = 0; rz < rows - 1; rz++) {
      for (let cx = 0; cx < cols - 1; cx++) {
        const a = rz * cols + cx;
        const b = a + 1;
        const c = a + cols;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    // Visual-only extended topographic terrain apron fading into distant golden-hour fog
    const EXT = 5200;
    const R = 16;
    const sampleGridH = (wx, wz) => {
      if (!grid) return 0;
      const fx = clamp(wx / W, 0, 1) * (cols - 1);
      const fz = clamp(wz / D, 0, 1) * (rows - 1);
      const cx0 = Math.min(cols - 2, Math.max(0, Math.floor(fx)));
      const rz0 = Math.min(rows - 2, Math.max(0, Math.floor(fz)));
      const tx = fx - cx0;
      const tz = fz - rz0;
      const h00 = hAt(cx0, rz0);
      const h10 = hAt(cx0 + 1, rz0);
      const h01 = hAt(cx0, rz0 + 1);
      const h11 = hAt(cx0 + 1, rz0 + 1);
      return (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
    };
    const apronY = (wx, wz) => {
      const dxOut = wx < 0 ? -wx : (wx > W ? wx - W : 0);
      const dzOut = wz < 0 ? -wz : (wz > D ? wz - D : 0);
      const outDist = Math.hypot(dxOut, dzOut);
      const edgeH = sampleGridH(wx, wz);
      if (outDist <= 0) return edgeH;
      const rolling =
        Math.sin(wx * 0.0028 + wz * 0.0014) * 20 +
        Math.cos(wz * 0.0034 - wx * 0.0019) * 17 +
        Math.sin((wx + wz) * 0.0062) * 9 +
        Math.sin(wx * 0.0085 - wz * 0.0052) * 8.5 +
        Math.cos((wx - wz) * 0.0047) * 7 -
        4;
      const tSmooth = Math.min(1, outDist / 480);
      const blend = tSmooth * tSmooth * (3 - 2 * tSmooth);
      const taper = 1 - 0.65 * Math.min(1, outDist / EXT);
      return (edgeH * (1 - blend) + rolling * blend) * taper;
    };

    const ringDist = [];
    for (let r = 0; r <= R; r++) {
      ringDist.push(EXT * Math.pow(r / R, 1.7));
    }
    const xsInner = Array.from({ length: cols }, (_, i) => (i / (cols - 1)) * W);
    const zsInner = Array.from({ length: rows }, (_, i) => (i / (rows - 1)) * D);
    const xsLeft = Array.from({ length: R + 1 }, (_, i) => -ringDist[R - i]);
    const xsRight = Array.from({ length: R + 1 }, (_, i) => W + ringDist[i]);
    const zsTop = Array.from({ length: R + 1 }, (_, i) => -ringDist[R - i]);
    const zsBottom = Array.from({ length: R + 1 }, (_, i) => D + ringDist[i]);

    const addApronPatch = (xArr, zArr) => {
      const base = verts.length / 6;
      const xn = xArr.length;
      const zn = zArr.length;
      const eps = 18;
      for (let zi = 0; zi < zn; zi++) {
        const z = zArr[zi];
        for (let xi = 0; xi < xn; xi++) {
          const x = xArr[xi];
          const y = apronY(x, z);
          const nx = (apronY(x - eps, z) - apronY(x + eps, z)) / (2 * eps);
          const nz = (apronY(x, z - eps) - apronY(x, z + eps)) / (2 * eps);
          const nl = Math.hypot(nx, 1.0, nz) || 1;
          pushV(x, y, z, nx / nl, 1.0 / nl, nz / nl);
        }
      }
      for (let zi = 0; zi < zn - 1; zi++) {
        for (let xi = 0; xi < xn - 1; xi++) {
          const a = base + zi * xn + xi;
          const b = a + 1;
          const c = a + xn;
          const d = c + 1;
          indices.push(a, c, b, b, c, d);
        }
      }
    };

    // North, South, West, East strips & 4 corner aprons
    addApronPatch(xsInner, zsTop);
    addApronPatch(xsInner, zsBottom);
    addApronPatch(xsLeft, zsInner);
    addApronPatch(xsRight, zsInner);
    addApronPatch(xsLeft, zsTop);
    addApronPatch(xsRight, zsTop);
    addApronPatch(xsLeft, zsBottom);
    addApronPatch(xsRight, zsBottom);

    return {
      vertices: new Float32Array(verts),
      indices: new Uint16Array(indices),
      indexCount: indices.length
    };
  }

  // Static scenery batches are rebuilt only when the simulation regenerates terrain.
  const LANDSCAPE_VS = `#version 300 es
    layout(location=0) in vec3 vertex;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 origin;
    layout(location=3) in vec3 size;
    layout(location=4) in vec3 pigment;
    layout(location=5) in vec3 rotation;
    uniform mat4 vp;
    uniform vec3 eye;
    out vec3 color;
    out vec3 detailPos;
    flat out float material;
    void main(){
      float dist = length(origin-eye);
      float scale = 1.0;
      if (rotation.z > 0.0) scale = 1.0-smoothstep(rotation.z*0.68,rotation.z,dist);
      mat2 yaw = mat2(cos(rotation.x),sin(rotation.x),-sin(rotation.x),cos(rotation.x));
      vec3 p = vertex*size*scale;
      p.y += p.x*rotation.y;
      p.xz = yaw*p.xz;
      vec3 n = normal / size;
      n.x -= n.y*rotation.y;
      n.xz = yaw*n.xz;
      float light = max(0.0,dot(normalize(n),normalize(vec3(0.68,0.63,0.47))));
      vec3 lit = pigment*(vec3(0.49,0.55,0.65)+vec3(0.80,0.68,0.49)*light);
      color = mix(lit,vec3(0.33,0.41,0.40),smoothstep(1000.0,5100.0,dist)*0.48);
      detailPos = origin+p;
      material = pigment.g > pigment.r*1.14 ? 1.0 : (abs(pigment.r-pigment.g)<0.04 ? 2.0 : 0.0);
      if (material>0.5) color *= 0.85+0.18*smoothstep(-0.75,0.75,vertex.y);
      gl_Position = vp*vec4(origin+p,1.0);
    }`;
  const LANDSCAPE_FS = `#version 300 es
    precision highp float;
    in vec3 color;
    in vec3 detailPos;
    flat in float material;
    uniform bool treeCanopy;
    out vec4 outColor;
    float randomCell(vec2 a) {
      vec3 q=fract(a.xyx*vec3(0.1031,0.1030,0.0973));
      q+=dot(q,q.yzx+33.33);
      return fract((q.x+q.y)*q.z);
    }
    float mottling(vec2 p) {
      vec2 i=floor(p), f=fract(p);
      f=f*f*(3.0-2.0*f);
      return mix(mix(randomCell(i),randomCell(i+vec2(1,0)),f.x),
        mix(randomCell(i+vec2(0,1)),randomCell(i+1.0),f.x),f.y);
    }
    void main(){
      vec3 col=color;
      vec2 p=detailPos.xz+detailPos.y*vec2(0.47,0.81);
      float visible=1.0-smoothstep(0.6,2.9,length(fwidth(detailPos)));
      if(visible>0.0 && material>0.5) {
        float patchiness=mottling(p*0.57);
        float fleck=mottling(p*2.1);
        if(material<1.5) {
          float leaves=mottling(detailPos.xy*1.75-detailPos.z*vec2(0.75,0.32));
          col *= 1.0+visible*((patchiness-0.5)*0.27+(fleck-0.5)*0.18+(leaves-0.5)*0.31);
          col += visible*vec3(0.065,0.072,0.038)*smoothstep(0.57,0.87,0.6*leaves+0.4*fleck);
        } else {
          float seam=abs(sin(detailPos.y*1.68+p.x*0.45+patchiness*2.5));
          col *= 1.0+visible*((fleck-0.5)*0.31+(patchiness-0.5)*0.17-0.11*(1.0-smoothstep(0.01,0.20,seam)));
          col=mix(col,col*vec3(0.69,0.86,0.42),visible*smoothstep(0.65,0.92,patchiness));
        }
      }
      if (treeCanopy) {
        float value=dot(col,vec3(0.2126,0.7152,0.0722));
        col=mix(vec3(value),col,0.65);
      }
      outColor=vec4(col,1.0);
    }`;

  function landscapeShapes() {
    function solid(sides, rings, rough) {
      const vertices = [];
      const point = (j,i) => {
        const a = i*2*Math.PI/sides + (j%2)*rough*0.42 + (sides===4 ? Math.PI/4 : 0);
        const radius = rings[j][1]*(1+rough*0.13*Math.sin(a*3+j*1.6));
        return [Math.cos(a)*radius,rings[j][0],Math.sin(a)*radius];
      };
      function tri(a,b,c) {
        const [x,y,z] = b.map((v,i)=>v-a[i]);
        const [u,v,w] = c.map((n,i)=>n-a[i]);
        const normal = [y*w-z*v,z*u-x*w,x*v-y*u];
        const len = Math.hypot(...normal);
        if (len<0.0001) return;
        for (const p of [a,b,c]) vertices.push(...p,...normal.map(q=>q/len));
      }
      for(let j=0;j<rings.length-1;j++) for(let i=0;i<sides;i++) {
        const a=point(j,i), b=point(j+1,i), c=point(j,i+1), d=point(j+1,i+1);
        tri(a,b,c); tri(c,b,d);
      }
      return new Float32Array(vertices);
    }
    // Close views use continuous normals across irregular rings. Sample the
    // surface on both sides of a vertex so there is no seam at the meridian.
    function detail(kind, medium=false) {
      const vertices = [];
      const unit = a => {
        const len = Math.hypot(...a) || 1;
        return a.map(v=>v/len);
      };
      const diff = (a,b) => a.map((v,i)=>v-b[i]);
      function surface(rows,cols,point) {
        const grid=[];
        for(let i=0;i<=rows;i++) {
          const ring=[];
          for(let j=0;j<cols;j++) {
            const t=i/rows, a=j*2*Math.PI/cols;
            const p=point(t,a);
            const u=diff(point(t+0.012,a),point(t-0.012,a));
            const v=diff(point(t,a+0.075),point(t,a-0.075));
            const normal=i===0?[0,-1,0]:i===rows?[0,1,0]:
              unit([u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]);
            ring.push([...p,...normal]);
          }
          grid.push(ring);
        }
        for(let i=0;i<rows;i++) for(let j=0;j<cols;j++) {
          const k=(j+1)%cols;
          const a=grid[i][j],b=grid[i+1][j],c=grid[i][k],d=grid[i+1][k];
          if(i>0) vertices.push(...a,...b,...c);
          if(i<rows-1) vertices.push(...c,...b,...d);
        }
      }
      if(kind==="stone") {
        const rounded = v => Math.sign(v)*Math.pow(Math.abs(v),0.79);
        surface(medium?5:12,medium?10:23,(t,a)=>{
          const h=Math.PI*(t-0.5), y=Math.sin(h);
          const r=Math.cos(h)*(0.97-0.14*y+0.055*Math.sin(3*a+2*y)+0.035*Math.cos(5*a-y));
          const x=rounded(r*Math.cos(a)), z=rounded(r*Math.sin(a));
          return [x+0.13*y,rounded(y)*0.87+0.075*Math.sin(4*x+1.3*z)+0.085*z,z];
        });
      } else if(kind==="crown") {
        // A shaded core with nine overlapping masses of leaves.
        const lobes=medium?4:9;
        for(let l=0;l<=lobes;l++) {
          const phi=l*2.39996, h=l===0?0:l/lobes*1.24-0.61;
          const spread=l===0?0:0.61*Math.sqrt(1-h*h);
          const radius=l===0?(medium?0.96:0.86):0.43+0.064*Math.cos(3*phi);
          surface(medium?4:l===0?8:6,medium?7:l===0?13:10,(t,a)=>{
            const y=Math.sin((t-0.5)*Math.PI);
            const r=radius*Math.sin(t*Math.PI)*(1+0.086*Math.sin(4*a+phi+y*2)+0.055*Math.cos(3*a-3*y));
            return [spread*Math.cos(phi)+r*Math.cos(a),h+radius*y,spread*Math.sin(phi)+r*Math.sin(a)];
          });
        }
      } else if(kind==="fir") {
        // Drooping branch fans in staggered whorls.
        for(let l=0;l<4;l++) {
          surface(medium?3:7,medium?11:32,(t,a)=>{
            const branch=Math.pow(0.5+0.5*Math.sin(a*8+l*1.94),0.64);
            const length=(0.98-l*0.164)*(0.74+0.26*branch+0.08*Math.sin(5*a+2*l));
            const r=length*(t<0.15?t/0.15:Math.pow(Math.max(0,(1-t)/0.85),1.4));
            return [r*Math.cos(a),-0.63+l*0.293+t*0.77-r*(0.09+0.16*branch),r*Math.sin(a)];
          });
        }
      } else {
        // Flared roots and three forked branches in trunk-local coordinates.
        for(let l=0;l<4;l++) {
          const a0=l*2.4;
          surface(6,10,(t,a)=>{
            const r=l===0?(1.28-0.67*t+0.32*Math.cos(5*a)*(1-t)**4):0.55*(1.03-t);
            const offset=l===0?0:t*t*4;
            return [r*Math.cos(a)+offset*Math.cos(a0),l===0?t*2-1:0.46+t*0.93,r*Math.sin(a)+offset*Math.sin(a0)];
          });
        }
      }
      return new Float32Array(vertices);
    }
    return {
      crown: solid(8,[[-1,0],[-0.48,0.86],[0.27,1],[0.79,0.68],[1,0]],0.64),
      trunk: solid(5,[[-1,1.18],[1,0.69]],0),
      stoneNear:detail("stone"), crownNear:detail("crown"),
      firNear:detail("fir"), trunkNear:detail("trunk"),
      stoneMid:detail("stone",true), crownMid:detail("crown",true), firMid:detail("fir",true),
      beam: solid(4,[[-1,0],[-1,Math.SQRT2],[1,Math.SQRT2],[1,0]],0),
      stone: solid(6,[[-1,0],[-0.32,1],[0.62,0.79],[1,0]],1),
      fir: solid(7,[[-0.8,0],[-0.64,1],[1,0]],0.45),
      tuft: solid(3,[[-1,1],[1,0]],0.15)
    };
  }

  function landscapeInstances(sim) {
    const data = {beam:[],stone:[],fir:[],tuft:[],trunk:[],crown:[]};
    let seed = sim.watershed.seed;
    const rand = () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
    function put(kind,x,y,z,w,h,d,color,angle=0,tilt=0,fade=0) {
      data[kind].push(x,y,z,w,h,d,...color,angle,tilt,fade);
    }
    const timber=[0.39,0.215,0.122], cap=[0.73,0.49,0.245];
    for (const b of sim.watershed.bridges) {
      const deck = (u)=>sim.bridgeHeight(b,b.v+u);
      const beam = (u,y,v,w,h,d,col,tilt=0) =>
        put("beam", b.x+(b.vertical?u:-v), y, b.z+(b.vertical?v:u), w,h,d,col,b.vertical?0:Math.PI/2,tilt);
      const step = b.span/6;
      for(let i=-6;i<6;i++) {
        const u = (i+0.5)*step;
        const slope=(deck(u+step/2)-deck(u-step/2))/step;
        for(let k=0;k<3;k++) {
          const x=u+(k-1)*step/3;
          const tint=rand()*0.1;
          beam(x,deck(x)-0.85,0,step/6,0.91,25,[0.59+tint,0.35+tint,0.18+tint],slope);
        }
        for(const side of [-1,1]) {
          beam(u,deck(u)-2.3,side*21,step*0.51,1.15,2,timber,slope);
          beam(u,deck(u)+7.7,side*23,step*0.51,0.69,1.0,cap,slope);
          beam(u,deck(u)+3.6,side*23,step*0.51,0.42,0.63,timber,slope);
          if(i%2===0) {
            const x=i*step;
            beam(x,1.5,side*19,1.6,5,1.6,timber);
          }
        }
      }
      for(let i=-6;i<=6;i+=2) for(const side of [-1,1]) {
        const x=i*step;
        beam(x,deck(x)+3,side*23,1.4,6,1.4,timber);
        beam(x,deck(x)+9,side*23,1.7,0.6,1.7,cap);
      }
    }

    const clear = (x,z)=>sim.clearOfPlazas(x,z);
    const W=sim.worldW,D=sim.worldD;
    for(const prop of sim.landProps) {
      const {x,z,h,a,angle,evergreen,w,c,height}=prop;
      const y=sim.getTerrainHeight(x,z);
      if(h) {
          put("trunk",x,y+h*0.24-2,z,h*0.049,h*0.29,h*0.049,timber,angle);
          const green=evergreen?[0.125+a*0.07,0.245+a*0.085,0.225+a*0.044]:
            [0.21+a*0.15,0.32+a*0.13,0.205+a*0.055];
          put(evergreen?"fir":"crown",x,y+h*0.67,z,h*0.35,h*(evergreen?0.44:0.31),h*0.34,green,angle);
          if (evergreen) put("fir",x,y+h*0.87,z,h*0.23,h*0.37,h*0.24,[green[0]+0.04,green[1]+0.05,green[2]+0.04],angle);
          else put("crown",x+h*0.19*Math.cos(angle),y+h*0.82,z+h*0.19*Math.sin(angle),h*0.26,h*0.26,h*0.26,[green[0]+0.045,green[1]+0.048,green[2]+0.03],angle+1.7);
      } else {
          put("stone",x,y,z,w,height,w*0.77,[c,c+0.012,c-0.028],angle);
      }
    }
    // Meadow flowers and rushes share a small, distance-faded mesh.
    for(let i=0;i<3100;i++) {
      let x=rand()*W,z=rand()*D;
      if(i%3===0) {
        const r=sim.watershed.rivers[i%7%sim.watershed.rivers.length];
        const t=Math.round(r.start+rand()*(r.end-r.start));
        const v=r.center[t]+(i%2?1:-1)*(r.half[t]+9);
        x=r.vertical?v:t; z=r.vertical?t:v;
      }
      if(!clear(x,z)||sim.bankDistance(x,z)<2) continue;
      const wet=sim.bankDistance(x,z)<25;
      const color=wet?[0.20,0.38,0.15]:[0.44,0.55,0.20];
      for(let j=0;j<5;j++) {
        const u=x+rand()*10-5,v=z+rand()*10-5,y=sim.getTerrainHeight(u,v);
        const h=wet?2+rand()*3:0.9+rand()*1.6;
        put("tuft",u,y+h-0.4,v,0.85,h,0.75,color,j,0,530);
        if(!wet && j===0) put("stone",u,y+h*2-0.5,v,0.84,0.64,0.82,i%2?[1,0.78,0.22]:[0.98,0.95,0.84],j,0,390);
      }
    }
    return data;
  }

  class SocietyRenderer {
    constructor(canvas, sim) {
      this.canvas = canvas;
      this.labelCanvas = document.getElementById("label-canvas");
      this.labelCtx = this.labelCanvas ? this.labelCanvas.getContext("2d") : null;
      this.sim = sim;

      this.viewW = 1280;
      this.viewH = 800;
      this.dpr = 1;
      this.renderScale = 1;
      this.scaleSamples = 0;

      this.fov = (44 * Math.PI) / 180;
      this.near = 25;
      this.far = 24000;
      this.vp = new Float32Array(16);
      this.camPos = [0, 0, 0];
      this.camForward = [0, 0, -1];
      this.camRight = [1, 0, 0];
      this.camUp = [0, 1, 0];
      this.focalPx = 800;

      // Temporal-EMA heatmap field (56x39 grid) with per-category tracking for vivid zones
      this.hmCols = 56;
      this.hmRows = 39;
      this.hmCatCount = 6;
      const hmCount = this.hmCols * this.hmRows;
      this.hmCurR = new Float32Array(hmCount);
      this.hmCurG = new Float32Array(hmCount);
      this.hmCurB = new Float32Array(hmCount);
      this.hmCurW = new Float32Array(hmCount);
      this.hmEmaR = new Float32Array(hmCount);
      this.hmEmaG = new Float32Array(hmCount);
      this.hmEmaB = new Float32Array(hmCount);
      this.hmEmaW = new Float32Array(hmCount);
      this.hmCatCur = new Float32Array(hmCount * this.hmCatCount);
      this.hmCatEma = new Float32Array(hmCount * this.hmCatCount);
      this.hmCatTmp = new Float32Array(hmCount * this.hmCatCount);
      this.hmCatBlur = new Float32Array(hmCount * this.hmCatCount);
      this.hmLens = null;
      this.hmInitialized = false;
      this.hmLastSampleSec = -10;
      this.hmLastRenderSec = -1;
      this.hmLastYear = -1;
      this.camAnim = null;
      this.autoSpin = true;
      this.spinSpeed = 0.048; // ~1 slow 360° spin every ~2.2 min
      this.curSpinSpeed = this.spinSpeed;
      this.userInteracting = false;
      this._visibleChatIds = new Set();
      this.visibleChatBalloons = [];
      this.speakingChatKey = null;
      this.resetChatStats();

      this.resetView();

      this.gl = canvas.getContext("webgl2", { alpha: false, antialias: true, stencil: true, powerPreference: "high-performance" });
      if (!this.gl) {
        throw new Error("WebGL2 is unavailable");
      }
      this._initGL();
      this.resize();
      this._updateCamera();
    }

    resetChatStats() {
      this._ambientChats = [];
      this._ambientChatNextSec = 0;
      this.visibleChatBalloons = [];
      this.speakingChatKey = null;
      this._recentAmbByCat = Object.create(null);
      this._recentlyShownTexts = [];
      this.ambientChatCounts = {
        couple: 0,
        toddler: 0,
        youth: 0,
        courting: 0,
        debate: 0,
        coalition: 0,
        interfaith: 0,
        elder: 0,
        struggle: 0,
        affluent: 0,
        civic: 0,
        moral_dilemma: 0,
        shock_boom: 0,
        shock_famine: 0,
        shock_plague: 0,
        drama_gilded: 0,
        drama_revival: 0,
        drama_culture: 0,
        drama_riot: 0,
        drama_war: 0,
        drama_crusade: 0,
        drama_revolution: 0,
        drama_martial: 0,
        drama_democracy: 0,
        drama_monarchy: 0,
        drama_theocracy: 0,
        drama_oligarchy: 0,
        drama_dictatorship: 0,
        drama_colonization: 0,
        drama_ai: 0,
        drama_capitalism: 0,
        drama_socialism: 0,
        drama_communism: 0,
        drama_altruism: 0,
        drama_secularism: 0,
        drama_techno: 0,
        drama_madmax: 0,
        drama_chaos: 0
      };
      this.ambientChatTotal = 0;
    }

    getAmbientChatStats() {
      return {
        counts: this.ambientChatCounts ? { ...this.ambientChatCounts } : {},
        total: this.ambientChatTotal || 0
      };
    }

    _pickFreshAmbient(pool, cat = "general") {
      if (!pool || !pool.length) return "";
      const byCat = this._recentAmbByCat || (this._recentAmbByCat = Object.create(null));
      const recent = byCat[cat] || (byCat[cat] = []);
      const fresh = pool.filter((s) => !recent.includes(s));
      const src = fresh.length ? fresh : pool;
      const chosen = src[Math.floor(Math.random() * src.length)];
      const maxKeep = Math.min(Math.max(1, pool.length - 1), 11);
      recent.push(chosen);
      while (recent.length > maxKeep) recent.shift();
      return chosen;
    }

    _pickFreshPair(pairs, cat = "general") {
      if (!pairs || !pairs.length) return { text: "", reply: "" };
      const byCat = this._recentAmbByCat || (this._recentAmbByCat = Object.create(null));
      const recent = byCat[cat] || (byCat[cat] = []);
      const fresh = pairs.filter((pair) => !recent.includes(pair[0]));
      const src = fresh.length ? fresh : pairs;
      const chosen = src[Math.floor(Math.random() * src.length)];
      const maxKeep = Math.min(Math.max(1, pairs.length - 1), 9);
      recent.push(chosen[0]);
      while (recent.length > maxKeep) recent.shift();
      return { text: chosen[0], reply: chosen[1] };
    }

    _nearestCityName(p, sim) {
      const spots = sim && sim.hotspots;
      if (!spots || !spots.length) return "the basin";
      let best = spots[0];
      let bestD2 = Infinity;
      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const dx = p.x - s.x;
        const dz = p.z - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = s;
        }
      }
      return best && best.name ? best.name : "the square";
    }

    _buildAmbientLine(p, other, relation, sim) {
      const pol = sim.coalitions[p.politics];
      const rel = sim.religions[p.religion];
      const otherFirst = other && other.name ? other.name.split(" ")[0] : "";
      const city = this._nearestCityName(p, sim);
      const shockType = (sim.shock && sim.shock.remaining > 0) ? sim.shock.type : null;

      if (shockType && Math.random() < 0.45) {
        if (shockType === "boom") {
          const picked = this._pickFreshPair([
            [`Man, business in ${city} is flying right now!`, "Right? Every shop on the street is packed."],
            ["Have you seen the docks today? Crazy busy.", "Oh yeah, boats have been unloading since dawn."],
            ["My orders literally doubled overnight.", "Same here—can barely keep up with it all."],
            ["Feels like everybody's hiring this year.", "Even the corner bakery took on two extra hands."],
            ["Best paychecks we've seen in years, honestly.", "Makes the walk home feel a whole lot lighter."],
            [`${city} has such a buzz to it tonight.`, "Whole square feels alive right now."],
            ["Even the little stalls are doing great.", "About time hard work paid off around here."],
            ["What a season we're having across the valley.", "Hope it keeps rolling straight through autumn."]
          ], "shock_boom");
          return { category: "shock_boom", text: picked.text, reply: picked.reply, accent: "#4ade80", icon: "✦" };
        }
        if (shockType === "famine") {
          const picked = this._pickFreshPair([
            ["Grain supplies are getting pretty tight.", "Yeah, we've been stretching every loaf all week."],
            ["Did the supply wagons arrive half-empty again?", "Half-empty, yep. Whole street's rationing now."],
            [`Tough winter we're having out near ${city}.`, "We'll make it if we look out for each other."],
            ["Really hoping the harvest turns around soon.", "Same—everyone's still saving seeds for spring."],
            ["Shelves look pretty bare down at the market.", "Even the bigger houses are cutting portions."],
            ["Got enough in the pot for supper tonight?", "Barely, though let's pool whatever we've got."],
            [`That cold wind through ${city} isn't helping.`, "No kidding. Let's go check on the older folks."],
            ["Strange rationing every crust like this.", "At least the neighbors are pulling together."]
          ], "shock_famine");
          return { category: "shock_famine", text: picked.text, reply: picked.reply, accent: "#fb923c", icon: "•" };
        }
        if (shockType === "plague") {
          const picked = this._pickFreshPair([
            ["Be careful—people are still catching that fever.", "Got it, I've been steering clear of packed lanes."],
            [`Heard the healers in ${city} are totally swamped.`, "Let's drop fresh herbs on their doorstep later."],
            ["Just checking how everyone's holding up over here.", "Half our block's staying inside tonight."],
            [`The streets near ${city} feel so empty tonight.`, "Better safe indoors till this whole thing blows over."],
            ["Clinic's running out of clean cloth again.", "I've got spare linen—I'll bring a bundle over."],
            ["Staying out of the big crowds, I hope?", "Definitely. Just stepped out for fresh water."],
            ["How are the folks down your road doing?", "Tired mostly, though nobody's taking silly risks."],
            ["Left a warm lantern out for sick neighbors.", "Small things help a ton on nights like this."]
          ], "shock_plague");
          return { category: "shock_plague", text: picked.text, reply: picked.reply, accent: "#f87171", icon: "✚" };
        }
      }

      const dramaThemes = sim.getActiveDramaChatThemes ? sim.getActiveDramaChatThemes() : [];
      if (dramaThemes.length > 0 && Math.random() < 0.82) {
        const theme = (other && other.moral !== p.moral && Math.random() < 0.15)
          ? "moral_dilemma"
          : dramaThemes[(Math.random() * dramaThemes.length) | 0];
        if (theme === "drama_gilded") {
          const pairs = p.wealth >= 75
            ? [
                ["Honestly, the hilltop lanes ought to stay private.", "Right? Keep the noise down in the lower valleys."],
                ["Rents doubled again—best return we've seen in years.", "And the finest estates stay in proper hands."],
                ["Only investors belong on this ridge, don't you think?", "Agreed. Too many cramped stalls crowding the view."],
                [`Notice how clean ${city}'s upper terrace is lately?`, "Worth every coin to keep it exclusive."],
                ["Lower-lane wages are none of my ledger's concern.", "Exactly—everyone earns what their station demands."],
                ["Let's keep our trade deals inside our own circle.", "Good call. Trust stays much stronger up here."]
              ]
            : [
                ["Half this town's coin sits locked up on that ridge!", "While the rest of us pull double shifts for scraps."],
                ["Did they really hike stall rents again this morning?", "Yeah—rules only squeeze folks working down here."],
                ["Up on the hill they're feasting while bread jumps twice.", "Wait till the lower quarters finally push back."],
                ["Tired of getting pushed out of every decent plaza!", "Funny how our pockets shrink while theirs grow fatter."],
                [`Walked past the velvet halls near ${city}—must be nice.`, "Feels like two completely different worlds now."],
                ["Tax breaks for the rich and higher fees for us?", "Nobody down here forgets who wrote these terms."]
              ];
          const picked = this._pickFreshPair(pairs, "drama_gilded");
          return { category: "drama_gilded", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "◈" };
        }
        if (theme === "drama_revival") {
          const rName = rel ? rel.name : "Solari";
          const pairs = p.religion !== 4
            ? [
                [`The ${rName} bells are ringing across every single hill!`, `About time the whole valley remembered its faith.`],
                [`More folks joined our ${rName} vigil tonight!`, `You can feel a real awakening sweeping through ${city}.`],
                ["Secular pride has blinded half the square for years.", `Keep speaking out—every quarter needs the truth!`],
                [`Don't compromise with folks who reject ${rName}!`, "Not a step back! Our halls are packed to the doors."],
                ["Walk with faithful neighbors, not skeptics.", "Right—our devotion is turning this whole city around."],
                [`Even outsiders are asking about ${rName} now.`, "The revival's only getting stronger every sunset!"]
              ]
            : [
                ["They're preaching on every single corner lately!", "Seriously—can't even cross the square without a sermon."],
                [`Feels like ${city} council meetings turned into revival halls.`, "I just want civic peace without constant pressure."],
                ["Tried telling them I don't want to convert.", "And they followed you all the way down the lane?"],
                ["Miss when all five quarters respected private conscience.", "Now everything feels like an argument over belief."],
                ["Half the banners got swapped out overnight!", "Keep your head down—it's tense by the fountain."],
                ["Can't even grab bread without getting lectured!", "Wish folks would just leave neighbors alone."]
              ];
          const picked = this._pickFreshPair(pairs, "drama_revival");
          return { category: "drama_revival", text: picked.text, reply: picked.reply, accent: "#c084fc", icon: "✧" };
        }
        if (theme === "drama_culture") {
          const pName = pol ? pol.name : "our side";
          const picked = this._pickFreshPair([
            ["Did you see that heated march outside the hall?", "Yeah, nobody even talks across the aisle anymore."],
            ["Half the block boycotted rival stalls this week.", "Wait till the next cycle—it's only getting louder."],
            [`You're either backing ${pName} or standing in our way!`, "Whoa, calm down—that's why neighbors stopped speaking!"],
            ["Even old friends are splitting over politics now.", "I know—mixed couples on our lane argue nonstop."],
            [`Keep ${pName} strong and push the rivals out!`, "Everyone's picking corners across the whole basin."],
            [`${city} won't hold together if this feud keeps climbing.`, "Tell that to the crowds shouting by the gate!"],
            ["Honestly, I avoid crossing through their quarter now.", "Same here—feels like one spark starts a shouting match."],
            ["Never seen the town this sharply divided.", "Flags, banners, arguments—every single street feels wired."]
          ], "drama_culture");
          return { category: "drama_culture", text: picked.text, reply: picked.reply, accent: "#fb7185", icon: "⚡" };
        }
        if (theme === "drama_riot") {
          const picked = this._pickFreshPair([
            ["Bread prices just doubled again—marching uphill now!", "Count me in! Nobody starves while the ridge feasts."],
            ["Everyone grab your banners near the lower square!", "Straight up to the richest hall—no more squeezing us!"],
            ["They're boarding up the upper terraces right now!", "Won't stop the crowd pouring up the slope."],
            [`Lower quarters at ${city} are boiling over tonight!`, "About time those velvet halls heard our boots!"]
          ], "drama_riot");
          return { category: "drama_riot", text: picked.text, reply: picked.reply, accent: "#f97316", icon: "🔥" };
        }
        if (theme === "drama_war") {
          const picked = this._pickFreshPair([
            ["Rival banners spotted crossing the central basin!", "Sound the bells—form up in front of the hall!"],
            [`Our scouts say ${city}'s hill column is already marching!`, "Meet them on the ridge before they reach the plaza!"],
            ["Get the children and elders clear of the lower valley!", "Hurry—two warbands are closing in right down there!"],
            ["Hold the terrace! If our hall falls, the whole hill flips!", "Not giving up a single stone—stay beside me!"]
          ], "drama_war");
          return { category: "drama_war", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "⚔" };
        }
        if (theme === "drama_crusade") {
          const picked = this._pickFreshPair([
            ["Our sacred banners are marching on the rival hill!", "No compromise—the valley will kneel to true faith!"],
            ["Look at the hillside—two rival crusades are colliding!", "Stay together, they're converting anyone stranded outside!"],
            [`Protect the ${city} sanctuary before they breach the gates!`, "Lock arms along the steps—stand fast!"],
            ["Even neighbors of decades are glaring across the plaza.", "Belief turned to steel overnight across every hill."]
          ], "drama_crusade");
          return { category: "drama_crusade", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "✦" };
        }
        if (theme === "drama_revolution") {
          const picked = this._pickFreshPair([
            ["Every square is rising tonight—bring down the old order!", "To the upper halls! Time to turn the whole city upside down!"],
            ["Half the guard just threw off their coats and joined us!", "Keep pushing! The plaza belongs to the crowd now!"],
            [`They're storming ${city} City Hall as we speak!`, "Won't be long till every banner switches sides!"],
            ["Loyalists are rallying up on the wealthier ridges!", "Then we march right up there and meet them head-on!"]
          ], "drama_revolution");
          return { category: "drama_revolution", text: picked.text, reply: picked.reply, accent: "#f43f5e", icon: "⚑" };
        }
        if (theme === "drama_martial") {
          const picked = this._pickFreshPair([
            ["Keep moving—patrols are clearing minorities off the square!", "Duck toward the side lanes till they pass!"],
            ["Curfew orders just posted outside the City Hall doors.", "Heard resistance cells are planning an ambush down south."],
            [`${city} feels like a fortress under lockdown tonight.`, "One wrong word and a squad shuts the whole block down."],
            ["Meet after dusk near the lower ridge—stay off the main terrace.", "Copy that. Nobody wants to cross a state patrol alone."]
          ], "drama_martial");
          return { category: "drama_martial", text: picked.text, reply: picked.reply, accent: "#a855f7", icon: "🛡" };
        }
        if (theme === "drama_democracy") {
          const picked = this._pickFreshPair([
            ["Did you cast your ballot at the hall already?", "Yes! Every coalition's making a huge push this cycle."],
            ["Wonder which bloc wins the plaza by sundown?", "Feels wide open—two coalitions are basically neck-and-neck."],
            ["Love how power shifts smoothly when votes are tallied.", "Makes every single debate on this terrace matter."],
            [`Turnout at ${city} looks stronger than last election!`, "Folks actually feel heard when the hall flips peacefully."]
          ], "drama_democracy");
          return { category: "drama_democracy", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "✓" };
        }
        if (theme === "drama_oligarchy") {
          const picked = this._pickFreshPair([
            ["Another rent hike passed by the hilltop board!", "Only the top estates ever get a vote in that chamber."],
            [`Notice the inner circle at ${city} dining behind velvet gates?`, "While lower-lane stalls carry half the district tax."],
            ["Wealth buys longevity, health, and the council keys here.", "Keep working—maybe one day someone breaks their lock."],
            ["Three richest families run every basin permit now.", "That's why folks are muttering down by the docks."]
          ], "drama_oligarchy");
          return { category: "drama_oligarchy", text: picked.text, reply: picked.reply, accent: "#eab308", icon: "♛" };
        }
        if (theme === "drama_dictatorship") {
          const picked = this._pickFreshPair([
            ["Lower your voice—the Supreme Capital expects obedience.", "Head down and keep moving; patrols are watching the steps."],
            [`All tribute carts from ${city} rolled toward Aurelia tonight.`, "Every hill feeds the capital while our benches sit silent."],
            ["Did they replace the third banner on the plaza already?", "Yes—only one party symbol flies over all six hills now."],
            ["Saw two dissenters scattered near the fountain.", "Nobody dares gather without regime clearance anymore."]
          ], "drama_dictatorship");
          return { category: "drama_dictatorship", text: picked.text, reply: picked.reply, accent: "#a855f7", icon: "★" };
        }
        if (theme === "drama_colonization") {
          const picked = this._pickFreshPair([
            ["Imperial ships and caravans are heading straight up our ridge!", "They're taxing the outer hills to build gold on the metropole."],
            [`Look at the new governor's banners going up over ${city}.`, "Next they'll try forcing everyone to drop local customs."],
            ["Metropole coffers swell every single sunset!", "Frontier folks are organizing a pushback along the slope."],
            ["Every shipment of grain leaves the valley for the high city.", "Won't stay quiet under imperial tariffs forever."]
          ], "drama_colonization");
          return { category: "drama_colonization", text: picked.text, reply: picked.reply, accent: "#eab308", icon: "⚑" };
        }
        if (theme === "drama_ai") {
          const picked = this._pickFreshPair([
            ["Did you get your AI route and health directive this morning?", "Yes! It cleared three fever pockets overnight—uncanny accuracy."],
            [`Every council seat at ${city} runs on algorithmic arbitration now.`, "Zero gridlock, clean air, and no street brawls since launch."],
            ["My Universal Compute Dividend landed right on schedule.", "Still feels wild letting a neutral core steer six whole cities."],
            ["Are we citizens anymore, or optimized variables in peace?", "Honestly? Best night's sleep our block's had all decade."]
          ], "drama_ai");
          return { category: "drama_ai", text: picked.text, reply: picked.reply, accent: "#22d3ee", icon: "◈" };
        }
        if (theme === "drama_capitalism") {
          const picked = this._pickFreshPair([
            ["Every corner stall in town is booming with fresh credit!", "Work hard, reinvest fast, and climb right up that hill!"],
            [`Did you see ${city}'s markets double trade volume this week?`, "Booming for founders—though rents up top aren't cheap."],
            ["No caps, free trade, pure hustle from dawn till dusk.", "Survival of the sharpest ledger—let the market run!"],
            ["Saved enough to back a caravan across the basin!", "That's the spirit—make your coin work while you sleep."]
          ], "drama_capitalism");
          return { category: "drama_capitalism", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "$" };
        }
        if (theme === "drama_socialism") {
          const picked = this._pickFreshPair([
            ["The new progressive clinic program opened on every hill!", "Already noticed even lower-lane elders looking healthier."],
            ["Top bracket taxes funded the whole grain guarantee today.", "Quiet peace of mind knowing nobody drops through the floor."],
            [`How's ${city} looking since the social safety dividend passed?`, "Wealth spread tightened fast and clinics aren't swamped anymore."],
            ["Some merchants grumble at the top tax bracket.", "Fair tradeoff when the whole valley actually thrives together."]
          ], "drama_socialism");
          return { category: "drama_socialism", text: picked.text, reply: picked.reply, accent: "#fb7185", icon: "✚" };
        }
        if (theme === "drama_communism") {
          const picked = this._pickFreshPair([
            ["Every household holds the exact same ration share now.", "No mansions on the ridge—all surpluses pooled into the commons."],
            ["Only one collective banner rises across all six plazas.", "Commissars are auditing anyone hoarding private coin."],
            [`Notice how flat the wealth ledger looks in ${city}?`, "Uniform, orderly—though anyone whispering dissent stays quiet."],
            ["From each lane to the collective pot!", "And steady rationing back to every block."]
          ], "drama_communism");
          return { category: "drama_communism", text: picked.text, reply: picked.reply, accent: "#ef4444", icon: "★" };
        }
        if (theme === "drama_altruism") {
          const picked = this._pickFreshPair([
            ["Left half my harvest credits with the folks down by the square.", "Saw them healing travelers near the fountain too—pure kindness."],
            ["Nobody asks for repayment around here anymore!", "Funny how sharing freely lifts the entire city twice as fast."],
            [`Everyone in ${city} feels like one big extended family tonight.`, "Look after the sick, gift what you can spare—simple."],
            ["Need an extra hand or warm supper for the kids?", "You're too generous—our whole lane looks out for yours too."]
          ], "drama_altruism");
          return { category: "drama_altruism", text: picked.text, reply: picked.reply, accent: "#34d399", icon: "♥" };
        }
        if (theme === "drama_techno") {
          const picked = this._pickFreshPair([
            ["The Tech Barons automated every workshop and locked the ridge!", "And raised platform tolls on everyone working the valley below."],
            ["Cyan cyber-sec patrols just swept past our market stalls.", "They own the network, the wealth, and every sensor on the hill."],
            [`Rumor says gig workers down in ${city} are disconnecting tonight!`, "About time somebody disrupted the Lords on their gilded spires."],
            ["Secular science up top, razor-thin wages down here.", "Hold fast—the uprising's gathering by the lower terrace."]
          ], "drama_techno");
          return { category: "drama_techno", text: picked.text, reply: picked.reply, accent: "#22d3ee", icon: "⚡" };
        }
        if (theme === "drama_madmax") {
          const picked = this._pickFreshPair([
            ["Water and grain only last inside the first oasis hill now!", "Raider warbands are tearing across the dust basins!"],
            ["Keep running—Chrome Marauders just hit the ridge caravan!", "Loot every spare credit or starve out in the scrub!"],
            [`The sky over ${city} looks choked in scorched amber dust.`, "Nobody steps outside without fighting for survival."],
            ["Hold the oasis perimeter—don't let raiders breach the water!", "Every street's a battleground out beyond the terrace!"]
          ], "drama_madmax");
          return { category: "drama_madmax", text: picked.text, reply: picked.reply, accent: "#ea580c", icon: "☠" };
        }
        if (theme === "drama_chaos") {
          const picked = this._pickFreshPair([
            ["Every faction just declared war on every other group!", "Nobody trusts a single neighbor—total pandemonium!"],
            ["Four mobs clashing at once across the valley!", "Grab the kids and get clear of the square right now!"],
            [`All order in ${city} vanished in half a sunset!`, "Sparks, looting, banners tearing down—pure anarchy!"],
            ["Wait—is there anyone NOT fighting right now?!", "Stay down! Every street's erupting at once!"]
          ], "drama_chaos");
          return { category: "drama_chaos", text: picked.text, reply: picked.reply, accent: "#ef4444", icon: "💥" };
        }
        if (theme === "drama_monarchy") {
          const m = sim.monarchId >= 0 ? sim.getPerson(sim.monarchId) : null;
          const mFirst = m && m.name ? m.name.split(" ")[0] : "the Sovereign";
          const picked = this._pickFreshPair(
            p.moral === 2
              ? [
                  [`Why does ${mFirst} rule just by birthright?!`, "Careful—royal guards don't enjoy crown criticism."],
                  ["No bloodline should own a city hall forever.", "Half the hill loves stability; the other wants freedom."],
                  [`More royal tithes heading up to ${city}?`, "Every coronation costs the frontier stalls dear."]
                ]
              : [
                  [`Long live Sovereign ${mFirst} over ${city}!`, "The Crown holds all six hills in steady peace."],
                  ["Royal banners look magnificent along the avenue!", "Loyalty to the house keeps faction strife out."],
                  [`Did you see the royal procession pass ${city}?`, "Gives the whole valley continuity and pride."]
                ],
            "drama_monarchy"
          );
          return { category: "drama_monarchy", text: picked.text, reply: picked.reply, accent: "#f59e0b", icon: "♛" };
        }
        if (theme === "drama_theocracy") {
          const picked = this._pickFreshPair(
            p.moral === 2 || p.religion === 4
              ? [
                  ["Sacred law shouldn't police private conscience!", "Whisper lower—clerical wardens are watching the square."],
                  ["Another sanctum decree closing free debates?", "Devout neighbors cheer, yet half of us feel cornered."],
                  [`Even council stalls in ${city} bow to temple elders now.`, "Hard to breathe when orthodoxy writes every statute."]
                ]
              : [
                  [`The Sacred Synod guides ${city} toward righteous order!`, "Every decree keeps the valley pure and united."],
                  ["May Solari's covenant bless every family on the hill!", "Faith and law as one—zero drift, zero chaos."],
                  ["Honoring the Clerics' fast brings harmony to all.", "Better moral discipline than endless street brawls."]
                ],
            "drama_theocracy"
          );
          return { category: "drama_theocracy", text: picked.text, reply: picked.reply, accent: "#c084fc", icon: "✧" };
        }
        if (theme === "drama_secularism") {
          const picked = this._pickFreshPair([
            [`Reason and civic law belong in ${city} Hall—not dogma!`, "Open inquiry lifted clinic health across the whole valley!"],
            ["Every faith is free privately, none rules the public square.", "Notice how calm neighborhoods feel under civic science?"],
            ["Libraries and guild workshops are packed all evening!", "When curiosity leads, folks talk instead of fighting."],
            ["Glad schools teach ethics without forcing any creed.", "Respect for conscience keeps trust climbing every year."]
          ], "drama_secularism");
          return { category: "drama_secularism", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "◎" };
        }
        if (theme === "moral_dilemma") {
          const mA = sim.morals && sim.morals[p.moral] ? sim.morals[p.moral].name : "Compassion";
          const mB = other && sim.morals && sim.morals[other.moral] ? sim.morals[other.moral].name : "Order";
          const picked = this._pickFreshPair([
            [`You really put ${mB} ahead of ${mA} right now?`, `Wait—without ${mB}, how does ${city} hold together?`],
            [`Look at this town: we need more ${mA}, not slogans!`, `Honestly, both ${mA} and ${mB} matter under pressure.`],
            [`Would you still defend ${mB} if decrees hurt neighbors?`, `Every ethic gets tested when times tighten like this.`],
            [`I'd rather trust ${mA} than blindly follow any faction.`, "Good debate—most fights start over which value comes first."]
          ], "moral_dilemma");
          return { category: "moral_dilemma", text: picked.text, reply: picked.reply, accent: "#34d399", icon: "⚖" };
        }
      }

      const options = [];

      if (relation === "couple") {
        options.push({
          category: "couple",
          build: () => {
            const picked = this._pickFreshPair([
              [otherFirst ? `${otherFirst}, what a gorgeous evening.` : "What a gorgeous evening out.", "Isn't it? Best walk we've had all week."],
              [`Want to wander toward ${city} for a bit?`, "Sure! Let's take the upper path."],
              [otherFirst ? `Hey ${otherFirst}, how are you holding up today?` : "How are you holding up today?", "Much better now that we're off the clock."],
              ["Look at how warm those lanterns glow on the hill.", "Makes the whole town look golden."],
              ["Still love just walking slow like this together.", "Yeah, I wouldn't trade these quiet miles."],
              ["Wanna grab hot tea down by the square?", "Oh, tea sounds amazing right now."],
              [otherFirst ? `${otherFirst}, you look pretty thoughtful today.` : "Hey, what's got you so quiet?", "Nothing bad—just enjoying the peace with you."],
              ["Notice how nice that breeze feels tonight?", "Oh yeah, warm evening air makes everything calmer."],
              ["Wait—should we pick up supper on the way home?", "Yes please, I'm starving after today!"]
            ], "couple");
            return { category: "couple", text: picked.text, reply: picked.reply, accent: "#f4b860", icon: "♥" };
          }
        });
      }

      if (relation === "child") {
        const isToddler = Boolean(other && other.age < 4);
        const childCat = isToddler ? "toddler" : "youth";
        const pairs = isToddler
          ? [
              [otherFirst ? `${otherFirst}, easy steps now!` : "Easy steps on the hill!", "I'm holding right on!"],
              [otherFirst ? `Hey ${otherFirst}, watch those stones.` : "Watch those stones right there.", "Whoa—careful! I got it!"],
              [otherFirst ? `${otherFirst}, take my hand going up.` : "Take my hand going uphill.", "Okay! Walking super slow."],
              ["Not too fast on the slope, okay buddy?", "Look how huge those towers are!"],
              [otherFirst ? `${otherFirst}, see the bright flags up there?` : "Can you spot the flags up high?", "Yeah! Look at the colors!"],
              ["Hear the town bells ringing right now?", "Ding dong, ding dong!"],
              [otherFirst ? `${otherFirst}, stick right beside me.` : "Stick right beside me on the path.", "Right next to you!"],
              ["Look who's walking all big today!", "Me! Watch how steady I go!"]
            ]
          : [
              [otherFirst ? `Hey ${otherFirst}, stick close in the crowd.` : "Stick close through the crowd.", "Right behind you, don't worry!"],
              ["So, how'd lessons go today?", "Pretty good! Wait till I tell you what happened."],
              ["Careful of the folks coming down the hill.", "Got it, slowing down!"],
              ["Remember to be polite to your elders today.", "Always am! Can we cut past the square later?"],
              [otherFirst ? `Hey ${otherFirst}, help me with this bag?` : "Mind helping with this bag a second?", "Sure, toss it over—easy!"],
              ["Who'd you end up walking home with at noon?", "Just friends from down by the bakery."],
              ["We're almost home past this next ridge.", "Bet I beat you to that lantern!"],
              ["Don't fill up before we cut warm bread tonight.", "Oh no chance—I can smell it from here!"]
            ];
        options.push({
          category: childCat,
          build: () => {
            const picked = this._pickFreshPair(pairs, childCat);
            return { category: childCat, text: picked.text, reply: picked.reply, accent: "#fde047", icon: "✦" };
          }
        });
      }

      if (relation === "courting") {
        options.push({
          category: "courting",
          build: () => {
            const picked = this._pickFreshPair([
              [otherFirst ? `Oh hey ${otherFirst}! Good bumping into you.` : "Oh hey! Funny bumping into you here.", "Hey! Always nice running into a friendly face."],
              ["Want to take a slow walk past the square?", "Sure, I'd love some company!"],
              [`Did you move down from ${city} too?`, "Just got here this season—still figuring out the streets."],
              ["What's got you out walking so late?", "Honestly just catching the evening breeze."],
              [otherFirst ? `Hey ${otherFirst}, mind if I walk with you?` : "Mind if I tag along for a bit?", "Not at all! Evening just got a lot better."],
              ["Wait—do I know you from up on the hill?", "Maybe! Were you at the market earlier?"],
              ["Know any good tea places near the plaza?", "I know a tiny cozy spot right behind the fountain."],
              ["The sunset view from this ridge is unreal.", "Let's check it out—no rush tonight."],
              ["Don't think we've actually met yet, have we?", "I don't think so! Nice finally catching you."]
            ], "courting");
            return { category: "courting", text: picked.text, reply: picked.reply, accent: "#38bdf8", icon: "♥" };
          }
        });
      }

      if (other) {
        const oPol = sim.coalitions[other.politics];
        const oRel = sim.religions[other.religion];

        if (other.politics !== p.politics && pol && oPol) {
          options.push({
            category: "debate",
            build: () => {
              const picked = this._pickFreshPair([
                [`Wait, why'd you go with ${oPol.name} this time?`, `Honestly, ${oPol.name} kept things steady over here.`],
                [`${pol.name} vs ${oPol.name}—we really need to debate this.`, "Alright, let's compare actual results, not slogans."],
                [`I still think ${pol.name} makes way more sense.`, `I get your side, though ${oPol.name} is right on taxes.`],
                [`Show me where ${oPol.name} actually delivered.`, "Check the trade lanes on the hill—doing pretty well."],
                [`Town's healthier with both ${pol.name} and ${oPol.name} talking.`, "Agreed. Better when everyone speaks up."],
                [`Honestly, ${city} runs smoother under ${pol.name}.`, "Let's see how people vote next cycle!"],
                ["Alright, that's a surprisingly fair point.", "Haha, maybe I'll change your mind before dark."],
                ["Looks like we're agreeing to disagree tonight.", "Fair enough! Always fun sparring with you."]
              ], "debate");
              return { category: "debate", text: picked.text, reply: picked.reply, accent: pol.color, icon: "▲" };
            }
          });
        } else if (other.politics === p.politics && pol) {
          options.push({
            category: "coalition",
            build: () => {
              const picked = this._pickFreshPair([
                [`${pol.name} has serious momentum right now, huh?`, "Totally—pretty much my whole street is on board."],
                [`Did you see how packed ${pol.name} hall was?`, "Huge crowd compared to last year."],
                [`Zero doubt I'm voting ${pol.name} again.`, "Same here—earned my vote completely."],
                [`${pol.name} really gets what ${city} needs.`, "That's what I've been saying all week."],
                [`Catch that ${pol.name} speech earlier today?`, "Yeah! Solid plan, zero fluff."],
                ["Awesome seeing more neighbors backing us.", "About time people tuned in!"],
                [`Think ${pol.name} actually wins this cycle?`, "Feels like it, as long as everyone shows up."],
                [`Sign the ${pol.name} sheet over in the square yet?`, "Did on my way up!"]
              ], "coalition");
              return { category: "coalition", text: picked.text, reply: picked.reply, accent: pol.color, icon: "▲" };
            }
          });
        }

        if (other.religion !== p.religion && rel && oRel) {
          options.push({
            category: "interfaith",
            build: () => {
              const picked = this._pickFreshPair([
                [`Glad our streets keep good peace with ${oRel.name} folks.`, `Right back at you—everyone in ${oRel.name} appreciates it.`],
                [`How's ${oRel.name} celebrating tonight's dusk?`, "Come by our gathering sometime, you'd love it."],
                [`Your ${oRel.name} lanterns look awesome from down here.`, `Thanks! Your ${rel.name} bells sounded really peaceful.`],
                [`Cool how ${rel.name} and ${oRel.name} get along so well.`, "Different songs, same warmth underneath."],
                [`${city} feels way richer with different faiths mingling.`, "Makes the whole hillside feel welcoming."],
                ["Always feel welcome walking past your quarter.", "Same here—neighbors look out for neighbors."],
                [`Think ${rel.name} and ${oRel.name} actually overlap a lot.`, "Way more than most people realize."],
                [`Have a peaceful night with your ${oRel.name} family!`, "Thanks—warm evening to yours too!"]
              ], "interfaith");
              return { category: "interfaith", text: picked.text, reply: picked.reply, accent: rel.color, icon: "✧" };
            }
          });
        }
      }

      if (p.age >= 68) {
        options.push({
          category: "elder",
          build: () => {
            const picked = this._pickFreshPair([
              [`Man, ${city} sure has changed since I was a kid.`, "Haha, love hearing your stories about the old square."],
              ["Watched three whole generations pass this corner.", "Crazy how fast the years stack up here."],
              ["Back in my day, those halls were canvas tents.", "No way! Hard to even picture that now."],
              ["No need to rush—life already flies fast enough.", "True that. Gotta enjoy an easy walk."],
              ["I helped plant the trees along this lower ridge.", "Oh really? Thank you—we love sitting under them."],
              ["Trust me, good boots matter a lot past seventy.", "Haha, I'm taking notes right now."],
              ["Young folks sprint everywhere while I take my time.", "You've earned the relaxed pace!"],
              ["Every bell chime still brings back old memories.", "Guess old places hold the best stories."]
            ], "elder");
            return { category: "elder", text: picked.text, reply: picked.reply, accent: "#cbd5e1", icon: "•" };
          }
        });
      }

      if (p.wealth < 15) {
        options.push({
          category: "struggle",
          build: () => {
            const picked = this._pickFreshPair([
              [`Still hunting for steady shifts in ${city}.`, "Hang in there—I saw openings down by the harbor!"],
              ["Rent near the plaza just keeps creeping up.", "Tell me about it. Same headache on our block."],
              ["Flour went up again this week, seriously?", "Hit the baker at dawn—sometimes they discount loaves."],
              ["Grabbing evening shifts wherever I can find them.", "Tomorrow's caravan usually needs extra hands."],
              ["Really wish the guild would hire more helpers.", "I'll keep my ears open and tell you first."],
              ["Need new boots soon—these are paper thin.", "Rough month, yeah. We'll scrape through it."],
              ["Stretching every single coin till payday.", "Hey, happy to split bread if you need any tonight."],
              ["Just waiting on one lucky break, you know?", "Sending good luck your way—tide'll turn soon."]
            ], "struggle");
            return { category: "struggle", text: picked.text, reply: picked.reply, accent: "#fbbf24", icon: "•" };
          }
        });
      }

      if (p.wealth > 180) {
        options.push({
          category: "affluent",
          build: () => {
            const picked = this._pickFreshPair([
              [`${city} trade's moving really fast this season, huh?`, "Biggest margins I've seen at the bazaar in years."],
              ["Thinking of backing a new caravan east this month.", "Smart play—coastal demand practically doubled."],
              ["Adding two more wagons to the morning run.", "Nice! Let me know if you need drivers."],
              ["Quality at the craft stalls really jumped lately.", "Right? I might even sponsor the fall festival."],
              ["Finally wrapped up the wool ledgers tonight.", "Finishing accounts before dusk is the secret!"],
              ["Might put some money into the hillside hall.", "Folks around town would really appreciate that."],
              [`Looks like ${city} granaries need more room soon.`, "Perfect time to invest while things boom."],
              ["Tried that vintage up on the upper terrace yet?", "Yes! Worth every single coin."]
            ], "affluent");
            return { category: "affluent", text: picked.text, reply: picked.reply, accent: "#34d399", icon: "✦" };
          }
        });
      }

      if ((relation === "neighbor" && dramaThemes.length === 0) || options.length === 0) {
        options.push({
          category: "civic",
          build: () => {
            const picked = this._pickFreshPair([
              [`Such a calm evening over ${city}, isn't it?`, "Feels super peaceful. Everybody's out walking."],
              [`Want to meet down at ${city} plaza later?`, "Sure! Give me an hour and I'll head over."],
              ["Hey, did you hear the council bells earlier?", "I did—wonder what they're voting on tomorrow."],
              ["How's your place holding up this week?", "Doing pretty good! Busy mornings, chill nights."],
              ["Headed uphill or walking down toward the stalls?", "Just looping the square before calling it a night."],
              [`Smells like fresh baked bread near ${city}!`, "Oh, that's the stone oven by the north gate."],
              ["That breeze off the ridge feels amazing.", "Wait till you see the new lanterns lit up there."],
              [pol ? `Anything new going on with ${pol.name}?` : "Couldn't ask for nicer walking weather.", "Pretty quiet—mostly just catching up with folks."],
              ["See you at tomorrow's market gathering!", "For sure! Have a great night!"]
            ], "civic");
            return {
              category: "civic",
              text: picked.text,
              reply: picked.reply,
              accent: rel ? rel.color : (pol ? pol.color : "#93c5d8"),
              icon: rel ? "✧" : "•"
            };
          }
        });
      }

      const activeCats = new Set((this._ambientChats || []).map((a) => a.category));
      const freshOpts = options.filter((o) => !activeCats.has(o.category));
      const pool = freshOpts.length ? freshOpts : options;
      return pool[Math.floor(Math.random() * pool.length)].build();
    }

    _buildAmbientReply(category, speaker, listener, sim) {
      const spFirst = speaker && speaker.name ? speaker.name.split(" ")[0] : "";
      const pol = sim.coalitions[listener ? listener.politics : 2];
      const rel = sim.religions[listener ? listener.religion : 4];
      switch (category) {
        case "couple":
          return {
            text: this._pickFreshAmbient([
              spFirst ? `${spFirst}, I'm right beside you.` : "Right beside you!",
              "Wouldn't miss this walk for anything.",
              "Look at the lantern glow tonight!",
              "Same here, completely.",
              "Let's take the scenic path home.",
              "Everything feels easier with you around.",
              "Best hour of my week, honestly.",
              spFirst ? `${spFirst}, you lead the way.` : "You lead the way!",
              "Warm air tonight, isn't it?",
              "Tea sounds amazing right now."
            ], "r_couple"),
            accent: "#f4b860",
            icon: "♥"
          };
        case "youth":
          return {
            text: this._pickFreshAmbient([
              "I'm right behind you!",
              "Okay, slowing down!",
              "Look how tall the hall looks!",
              "Can we walk past the square?",
              "I'm keeping right up!",
              "Lessons went great today!",
              "Wait till I tell you what happened!",
              "Race you to that lantern!"
            ], "r_youth"),
            accent: "#facc15",
            icon: "✦"
          };
        case "courting":
          return {
            text: this._pickFreshAmbient([
              spFirst ? `Hey ${spFirst}, glad I joined you!` : "So glad I joined you!",
              "Actually, I just got to town recently.",
              "I'd really love some company!",
              "The hill breeze feels so nice.",
              "Tell me more on the walk!",
              spFirst ? `Hey ${spFirst}, really nice meeting you.` : "Really nice meeting you!",
              "Sure, I know a quiet shortcut!",
              "My evening just got a lot brighter."
            ], "r_courting"),
            accent: "#38bdf8",
            icon: "♥"
          };
        case "debate":
          return {
            text: this._pickFreshAmbient([
              pol ? `Hear ${pol.name} out first!` : "Hear my side out first!",
              "Fair point, though I differ",
              "Wait till the next vote!",
              pol ? `${pol.name} built this district` : "Results speak louder!",
              "Good debate, neighbor",
              "Let's check the numbers first",
              "That argument's got teeth",
              "You might shift my view yet",
              "Town needs honest disagreement",
              "Still backing our platform!",
              "We'll see next council session"
            ], "r_debate"),
            accent: pol ? pol.color : "#60a5fa",
            icon: "▲"
          };
        case "coalition":
          return {
            text: this._pickFreshAmbient([
              pol ? `Count me in for ${pol.name}!` : "Count me in too!",
              "Exactly what I've been saying",
              "Hope our turnout stays high",
              "You nailed it, neighbor!",
              "Whole street agrees with us",
              `Saw ${pol ? pol.name : "our"} posters everywhere`,
              "Steady hands keep us strong",
              "Ready for next council vote!",
              "Couldn't agree more tonight",
              "Our voice is growing louder"
            ], "r_coalition"),
            accent: pol ? pol.color : "#818cf8",
            icon: "▲"
          };
        case "interfaith":
          return {
            text: this._pickFreshAmbient([
              rel ? `Warm wishes from ${rel.name}` : "Warm wishes to you",
              "Our traditions overlap a lot",
              "Happy to show you sometime!",
              "Peace between neighbors first",
              "I admired your lanterns too",
              "Kindness speaks every tongue",
              "Stop by our gathering sometime",
              "Harmony makes the hill bright",
              "Respect runs both ways here",
              "Good hearing another tradition"
            ], "r_interfaith"),
            accent: rel ? rel.color : "#c084fc",
            icon: "✧"
          };
        case "elder":
          return {
            text: this._pickFreshAmbient([
              "How true, times fly fast",
              "Tell me how the basin looked",
              "Wise words to remember",
              "Always good hearing your stories",
              "Walk gently on these stones",
              "You've seen so much change here",
              "Glad you're out this evening",
              "That bench still has your name!",
              "Old songs still hold truth",
              "Respect to your long years"
            ], "r_elder"),
            accent: "#cbd5e1",
            icon: "•"
          };
        case "struggle":
          return {
            text: this._pickFreshAmbient([
              "Hang in there, neighbor",
              "Saw openings near the harbor!",
              "Same boat this month...",
              "Let's look out for each other",
              "Tomorrow's caravan brings work",
              "Happy to split what bread I have",
              "Keep pushing, tide will turn",
              "Try the baker's stall at dawn",
              "Rough stretch, we'll endure",
              "Sending good luck your way"
            ], "r_struggle"),
            accent: "#fbbf24",
            icon: "•"
          };
        case "affluent":
          return {
            text: this._pickFreshAmbient([
              "Count my guild interested",
              "Let's review the ledger tonight",
              "Splendid year for commerce",
              "A wise investment indeed",
              "Send word to my counting house",
              "Margins on grain look solid",
              "Harbor routes never looked better",
              "Backing that venture sounds smart",
              "Meet at the upper salon later",
              "Prosperity lifts the whole quarter"
            ], "r_affluent"),
            accent: "#34d399",
            icon: "✦"
          };
        case "shock_boom":
          return {
            text: this._pickFreshAmbient([
              "Stalls are packed today!",
              "Best harvest wages in years",
              "Everyone's spirits are lifted!",
              "Coins jingling down every lane!",
              "Guild halls are hiring nonstop!",
              "Wait till you see the bazaar!",
              "What a time to open a shop!",
              "Caravans rolling in all evening",
              "Never seen the plaza livelier"
            ], "r_boom"),
            accent: "#4ade80",
            icon: "✦"
          };
        case "shock_famine":
          return {
            text: this._pickFreshAmbient([
              "We'll share our pantry too",
              "Praying rain breaks soon...",
              "Holding together gets us by",
              "Every neighbor counts right now",
              "Bringing soup over later",
              "Hope the south wagons make it",
              "Stretching stores till spring",
              "Lean days, stay strong friend",
              "Keep hope, clouds are gathering"
            ], "r_famine"),
            accent: "#fb923c",
            icon: "•"
          };
        case "shock_plague":
          return {
            text: this._pickFreshAmbient([
              "Keeping windows open for air",
              "Left broth at their doorstep",
              "Stay safe out there!",
              "Check on the elders nearby",
              "Stepping wide around crowds",
              "Healers are doing all they can",
              "Wash up and get plenty rest",
              "We'll outlast this wave too",
              "Sending herbs to your house"
            ], "r_plague"),
            accent: "#f87171",
            icon: "✚"
          };
        case "drama_gilded":
          return {
            text: this._pickFreshAmbient([
              "The gap keeps growing wider.",
              "Lower streets are fed up!",
              "Rents up there are sky high.",
              "Two cities on one hillside now.",
              "Keep the upper lanes quiet."
            ], "r_gilded"),
            accent: "#fbbf24",
            icon: "◈"
          };
        case "drama_revival":
          return {
            text: this._pickFreshAmbient([
              "Bells have rung all evening!",
              "Every corner's debating faith!",
              "The revival's sweeping town.",
              "Leave private belief alone!",
              "Halls are packed tonight."
            ], "r_revival"),
            accent: "#c084fc",
            icon: "✧"
          };
        case "drama_culture":
          return {
            text: this._pickFreshAmbient([
              "Everyone's picking sides now!",
              "Crowds are loud near the hall!",
              "Hard to stay neutral anymore.",
              "Streets feel sharply split.",
              "Hope tempers cool down soon."
            ], "r_culture"),
            accent: "#fb7185",
            icon: "⚡"
          };
        case "drama_riot":
          return {
            text: this._pickFreshAmbient([
              "Lower streets are marching!",
              "Lock the gates on the hill!",
              "We demand fair bread now!",
              "Crowds are surging uphill!"
            ], "r_riot"),
            accent: "#f97316",
            icon: "🔥"
          };
        case "drama_war":
          return {
            text: this._pickFreshAmbient([
              "Warbands are on the slope!",
              "Hold the City Hall plaza!",
              "Move civilians out of reach!",
              "Clashes across the valley!"
            ], "r_war"),
            accent: "#38bdf8",
            icon: "⚔"
          };
        case "drama_crusade":
          return {
            text: this._pickFreshAmbient([
              "Sacred columns are advancing!",
              "Guard our temple hill!",
              "Faiths clashing in the basin!",
              "Banners rising on the ridge!"
            ], "r_crusade"),
            accent: "#fbbf24",
            icon: "✦"
          };
        case "drama_revolution":
          return {
            text: this._pickFreshAmbient([
              "Topple the old elites!",
              "The uprising is spreading!",
              "Every square is flipping red!",
              "No turning back now!"
            ], "r_revolution"),
            accent: "#f43f5e",
            icon: "⚑"
          };
        case "drama_martial":
          return {
            text: this._pickFreshAmbient([
              "Stay clear of the patrols!",
              "Curfew on the upper hill!",
              "Watch the outer alleyways!",
              "Quiet—they're sweeping the square!"
            ], "r_martial"),
            accent: "#a855f7",
            icon: "🛡"
          };
        case "drama_democracy":
          return {
            text: this._pickFreshAmbient([
              "Did you vote at the hall?",
              "Close race this cycle!",
              "Peaceful ballot count tonight.",
              "New coalition takes the plaza!"
            ], "r_democracy"),
            accent: "#38bdf8",
            icon: "✓"
          };
        case "drama_oligarchy":
          return {
            text: this._pickFreshAmbient([
              "Upper estates hold all keys!",
              "Rents raised on the valley again.",
              "Three families steer everything.",
              "Hard breaking into the inner circle."
            ], "r_oligarchy"),
            accent: "#eab308",
            icon: "♛"
          };
        case "drama_dictatorship":
          return {
            text: this._pickFreshAmbient([
              "Tribute rolls to the Capital.",
              "Keep your voice low near patrols.",
              "One regime banner on every hill.",
              "No unauthorized gatherings!"
            ], "r_dictatorship"),
            accent: "#a855f7",
            icon: "★"
          };
        case "drama_colonization":
          return {
            text: this._pickFreshAmbient([
              "Imperial tribute leaves tonight.",
              "Frontier hills pushing back!",
              "Metropole banners on our square!",
              "New tariffs squeezing the basin."
            ], "r_colonization"),
            accent: "#eab308",
            icon: "⚑"
          };
        case "drama_ai":
          return {
            text: this._pickFreshAmbient([
              "AI directive stabilized the plaza.",
              "Clinics balanced automatically!",
              "Compute dividend arrived on time.",
              "Zero clashes under core routing."
            ], "r_ai"),
            accent: "#22d3ee",
            icon: "◈"
          };
        case "drama_capitalism":
          return {
            text: this._pickFreshAmbient([
              "Trade volume surging today!",
              "Invest fast while margins soar!",
              "Booming stalls across the hill!",
              "Open markets, fierce hustle!"
            ], "r_capitalism"),
            accent: "#fbbf24",
            icon: "$"
          };
        case "drama_socialism":
          return {
            text: this._pickFreshAmbient([
              "Universal clinics keeping all well!",
              "Progressive tax funded the square.",
              "Gini's shrinking smoothly now.",
              "Solid floor under every household."
            ], "r_socialism"),
            accent: "#fb7185",
            icon: "✚"
          };
        case "drama_communism":
          return {
            text: this._pickFreshAmbient([
              "Wealth pooled to the commons.",
              "Equal ration across every block.",
              "Collective banners over all halls.",
              "Hoarding stays strictly banned!"
            ], "r_communism"),
            accent: "#ef4444",
            icon: "★"
          };
        case "drama_altruism":
          return {
            text: this._pickFreshAmbient([
              "Neighbors sharing freely tonight!",
              "Every hand helps whoever's sick.",
              "No coin hoarded—gift it onward!",
              "Warmest season our town's known."
            ], "r_altruism"),
            accent: "#34d399",
            icon: "♥"
          };
        case "drama_techno":
          return {
            text: this._pickFreshAmbient([
              "Tech Barons own the whole ridge!",
              "Platform tolls climbing fast.",
              "Cyber-sec drones on the terrace!",
              "Workers organizing down below!"
            ], "r_techno"),
            accent: "#22d3ee",
            icon: "⚡"
          };
        case "drama_madmax":
          return {
            text: this._pickFreshAmbient([
              "Raiders spotted in the dust!",
              "Guard the last oasis water!",
              "Every scrap counts out here!",
              "Scavenge fast or move!"
            ], "r_madmax"),
            accent: "#ea580c",
            icon: "☠"
          };
        case "drama_chaos":
          return {
            text: this._pickFreshAmbient([
              "Total anarchy on every hill!",
              "Every camp fighting everyone!",
              "Take cover—mobs everywhere!",
              "Civil order completely shattered!"
            ], "r_chaos"),
            accent: "#ef4444",
            icon: "💥"
          };
        case "drama_monarchy":
          return {
            text: this._pickFreshAmbient([
              "Long live the Royal Crown!",
              "Royal banners fill the square.",
              "Another tithe to the Palace...",
              "Heirs gather near the Capital!"
            ], "r_monarchy"),
            accent: "#f59e0b",
            icon: "♛"
          };
        case "drama_theocracy":
          return {
            text: this._pickFreshAmbient([
              "Sacred decree across the hill!",
              "Bells call the faithful to prayer.",
              "Leave private conscience free!",
              "Sanctum elders hold the hall."
            ], "r_theocracy"),
            accent: "#c084fc",
            icon: "✧"
          };
        case "drama_secularism":
          return {
            text: this._pickFreshAmbient([
              "Reason guides the civic square.",
              "Open inquiry, zero dogma!",
              "Schools and guilds thriving.",
              "Free conscience for all neighbors."
            ], "r_secularism"),
            accent: "#38bdf8",
            icon: "◎"
          };
        case "moral_dilemma":
          return {
            text: this._pickFreshAmbient([
              "Principles come before factions!",
              "Wait—both values have merit.",
              "Compassion or Order? Tough call.",
              "Watch how character shows here."
            ], "r_moral"),
            accent: "#34d399",
            icon: "⚖"
          };
        default:
          return {
            text: this._pickFreshAmbient([
              "Sure, see you down at the plaza!",
              spFirst ? `Hey ${spFirst}, have a great evening!` : "Have a great evening!",
              "Super calm night tonight, huh?",
              "Couldn't ask for nicer weather.",
              "Save me a spot at the gathering!",
              "Catch you tomorrow morning!"
            ], "r_civic"),
            accent: rel ? rel.color : (pol ? pol.color : "#93c5d8"),
            icon: "•"
          };
      }
    }

    _compile(type, src) {
      const gl = this.gl;
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(sh) || "Shader compile error");
      }
      return sh;
    }

    _link(vsSrc, fsSrc) {
      const gl = this.gl;
      const p = gl.createProgram();
      gl.attachShader(p, this._compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(p, this._compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(p) || "Program link error");
      }
      return p;
    }

    _initGL() {
      const gl = this.gl;

      // 0. Procedural Golden Hour Sky Dome
      this.skyProg = this._link(SKY_VS, SKY_FS);
      this.skyVao = gl.createVertexArray();
      this.skyLoc = {
        camForward: gl.getUniformLocation(this.skyProg, "u_camForward"),
        camRight: gl.getUniformLocation(this.skyProg, "u_camRight"),
        camUp: gl.getUniformLocation(this.skyProg, "u_camUp"),
        aspect: gl.getUniformLocation(this.skyProg, "u_aspect"),
        tanHalfFov: gl.getUniformLocation(this.skyProg, "u_tanHalfFov"),
        time: gl.getUniformLocation(this.skyProg, "u_time"),
        tension: gl.getUniformLocation(this.skyProg, "u_tension"),
        wasteland: gl.getUniformLocation(this.skyProg, "u_wasteland"),
        aiGlow: gl.getUniformLocation(this.skyProg, "u_aiGlow")
      };

      // 1. Physical 3D Topographic Base Plate & GPU Heightmap Texture
      this.plateProg = this._link(PLATE_VS, PLATE_FS);
      this.plateVao = gl.createVertexArray();
      gl.bindVertexArray(this.plateVao);
      this.plateVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.plateVbo);
      this.plateIbo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.plateIbo);
      const pPos = gl.getAttribLocation(this.plateProg, "a_pos");
      const pNrm = gl.getAttribLocation(this.plateProg, "a_nrm");
      gl.enableVertexAttribArray(pPos);
      gl.vertexAttribPointer(pPos, 3, gl.FLOAT, false, 24, 0);
      gl.enableVertexAttribArray(pNrm);
      gl.vertexAttribPointer(pNrm, 3, gl.FLOAT, false, 24, 12);
      this.plateLoc = {
        vp: gl.getUniformLocation(this.plateProg, "u_vp"),
        dims: gl.getUniformLocation(this.plateProg, "u_dims"),
        camPos: gl.getUniformLocation(this.plateProg, "u_camPos"),
        landMap: gl.getUniformLocation(this.plateProg,"u_landMap"),
        grid: gl.getUniformLocation(this.plateProg,"u_grid"),
        time: gl.getUniformLocation(this.plateProg,"u_time"),
        heatmapTex: gl.getUniformLocation(this.plateProg, "u_heatmapTex"),
        showHeatmap: gl.getUniformLocation(this.plateProg, "u_showHeatmap"),
        spotCount: gl.getUniformLocation(this.plateProg, "u_spotCount"),
        spots: gl.getUniformLocation(this.plateProg, "u_spots"),
        basinCol: gl.getUniformLocation(this.plateProg, "u_basinCol"),
        borderCol: gl.getUniformLocation(this.plateProg, "u_borderCol"),
        tension: gl.getUniformLocation(this.plateProg, "u_tension"),
        wasteland: gl.getUniformLocation(this.plateProg, "u_wasteland"),
        aiGlow: gl.getUniformLocation(this.plateProg, "u_aiGlow")
      };

      this.heatmapTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.heatmapTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.hmBlurTmp = new Float32Array(this.hmCols * this.hmRows * 4);
      this.hmBlurBuf = new Float32Array(this.hmCols * this.hmRows * 4);
      this.hmTexBytes = new Uint8Array(this.hmCols * this.hmRows * 4);
      this.spotUniformArr = new Float32Array(6 * 4);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, this.hmCols, this.hmRows, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.hmTexBytes);

      this.heightTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.terrainVersion = -1;
      this.plateIndexCount = 0;
      this._initLandscape();
      this._syncTerrainGpu(this.sim);

      // 2b. Terrain-Conforming Floor City Plaques
      this.signProg = this._link(SIGN_VS, SIGN_FS);
      this.signLoc = {
        vp: gl.getUniformLocation(this.signProg, "u_vp"),
        center: gl.getUniformLocation(this.signProg, "u_center"),
        halfSize: gl.getUniformLocation(this.signProg, "u_halfSize"),
        rot: gl.getUniformLocation(this.signProg, "u_rot"),
        heightTex: gl.getUniformLocation(this.signProg, "u_heightTex"),
        dims: gl.getUniformLocation(this.signProg, "u_dims"),
        hGrid: gl.getUniformLocation(this.signProg, "u_hGrid"),
        hRange: gl.getUniformLocation(this.signProg, "u_hRange"),
        signTex: gl.getUniformLocation(this.signProg, "u_signTex")
      };
      const signUvs = [];
      const signIdx = [];
      const sCols = 16;
      const sRows = 16;
      for (let rz = 0; rz <= sRows; rz++) {
        for (let cx = 0; cx <= sCols; cx++) {
          signUvs.push(cx / sCols, rz / sRows);
        }
      }
      for (let rz = 0; rz < sRows; rz++) {
        for (let cx = 0; cx < sCols; cx++) {
          const a = rz * (sCols + 1) + cx;
          const b = a + 1;
          const c = a + sCols + 1;
          const d = c + 1;
          signIdx.push(a, c, b, b, c, d);
        }
      }
      this.signIndexCount = signIdx.length;
      this.signVao = gl.createVertexArray();
      gl.bindVertexArray(this.signVao);
      const signVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, signVbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(signUvs), gl.STATIC_DRAW);
      const signIbo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, signIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(signIdx), gl.STATIC_DRAW);
      const sUvLoc = gl.getAttribLocation(this.signProg, "a_uv");
      gl.enableVertexAttribArray(sUvLoc);
      gl.vertexAttribPointer(sUvLoc, 2, gl.FLOAT, false, 8, 0);
      this.anisoExt = gl.getExtension("EXT_texture_filter_anisotropic")
        || gl.getExtension("MOZ_EXT_texture_filter_anisotropic")
        || gl.getExtension("WEBKIT_EXT_texture_filter_anisotropic");
      this.maxAniso = this.anisoExt
        ? Math.min(8, gl.getParameter(this.anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1)
        : 1;
      this.citySignTextures = [];
      this.citySignKey = "";

      // 2. Ground Decals (XZ quads conforming to terrain)
      this.groundProg = this._link(GROUND_VS, GROUND_FS);
      this.groundStride = 10; // x, y, z, lx, lz, r, g, b, alpha, kind
      this.maxGroundQuads = 24000;
      this.groundData = new Float32Array(this.maxGroundQuads * 6 * this.groundStride);
      this.groundVao = gl.createVertexArray();
      gl.bindVertexArray(this.groundVao);
      this.groundVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.groundVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.groundData.byteLength, gl.DYNAMIC_DRAW);
      const gPos = gl.getAttribLocation(this.groundProg, "a_pos");
      const gLoc = gl.getAttribLocation(this.groundProg, "a_local");
      const gCol = gl.getAttribLocation(this.groundProg, "a_color");
      const gAlp = gl.getAttribLocation(this.groundProg, "a_alpha");
      const gKnd = gl.getAttribLocation(this.groundProg, "a_kind");
      gl.enableVertexAttribArray(gPos);
      gl.vertexAttribPointer(gPos, 3, gl.FLOAT, false, 40, 0);
      gl.enableVertexAttribArray(gLoc);
      gl.vertexAttribPointer(gLoc, 2, gl.FLOAT, false, 40, 12);
      gl.enableVertexAttribArray(gCol);
      gl.vertexAttribPointer(gCol, 3, gl.FLOAT, false, 40, 20);
      gl.enableVertexAttribArray(gAlp);
      gl.vertexAttribPointer(gAlp, 1, gl.FLOAT, false, 40, 32);
      gl.enableVertexAttribArray(gKnd);
      gl.vertexAttribPointer(gKnd, 1, gl.FLOAT, false, 40, 36);
      this.groundLoc = {
        vp: gl.getUniformLocation(this.groundProg, "u_vp"),
        heightTex: gl.getUniformLocation(this.groundProg, "u_heightTex"),
        dims: gl.getUniformLocation(this.groundProg, "u_dims"),
        hGrid: gl.getUniformLocation(this.groundProg, "u_hGrid"),
        hRange: gl.getUniformLocation(this.groundProg, "u_hRange")
      };

      // 3. 3D Lines
      this.lineProg = this._link(LINE_VS, LINE_FS);
      this.lineStride = 7; // x, y, z, r, g, b, a
      this.maxLineVerts = 140000;
      this.lineData = new Float32Array(this.maxLineVerts * this.lineStride);
      this.lineVao = gl.createVertexArray();
      gl.bindVertexArray(this.lineVao);
      this.lineVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.lineData.byteLength, gl.DYNAMIC_DRAW);
      const lPos = gl.getAttribLocation(this.lineProg, "a_pos");
      const lCol = gl.getAttribLocation(this.lineProg, "a_col");
      gl.enableVertexAttribArray(lPos);
      gl.vertexAttribPointer(lPos, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(lCol);
      gl.vertexAttribPointer(lCol, 4, gl.FLOAT, false, 28, 12);
      this.lineVpLoc = gl.getUniformLocation(this.lineProg, "u_vp");

      // 4. Hardware-Instanced 3D Multi-Part Sculpted Figurines
      this.figProg = this._link(FIG_VS, FIG_FS);
      this.figInstStride = 22; // x, z, r, h, cr, cg, cb, health, yOff, sel, facing, infPulse, walkPhase, walkAmp, look(seed, elder, child, flag), pose(headYaw, talk, armMode, attentive)
      this.maxFigInstancesF = 4500;
      this.maxFigInstancesM = 4500;
      this.figInstDataF = new Float32Array(this.maxFigInstancesF * this.figInstStride);
      this.figInstDataM = new Float32Array(this.maxFigInstancesM * this.figInstStride);

      const femGeo = buildFemaleFigurineGeometry();
      const maleGeo = buildMaleFigurineGeometry();
      const femShadowGeo = buildShadowFigurineGeometry(true);
      const maleShadowGeo = buildShadowFigurineGeometry(false);
      const heartGeo = buildHeartGeometry();
      const tributeOrbGeo = buildTributeOrbGeometry();
      const tributeRingGeo = buildTributeRingGeometry();
      this.figFemaleIndexCount = femGeo.indexCount;
      this.figMaleIndexCount = maleGeo.indexCount;
      this.figFemaleShadowIndexCount = femShadowGeo.indexCount;
      this.figMaleShadowIndexCount = maleShadowGeo.indexCount;
      this.heartIndexCount = heartGeo.indexCount;
      this.tributeOrbIndexCount = tributeOrbGeo.indexCount;
      this.tributeRingIndexCount = tributeRingGeo.indexCount;

      this.figInstVboF = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboF);
      gl.bufferData(gl.ARRAY_BUFFER, this.figInstDataF.byteLength, gl.DYNAMIC_DRAW);
      this.figFemaleVao = this._createFigVao(femGeo, this.figInstVboF);
      this.figFemaleShadowVao = this._createFigVao(femShadowGeo, this.figInstVboF);

      this.figInstVboM = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboM);
      gl.bufferData(gl.ARRAY_BUFFER, this.figInstDataM.byteLength, gl.DYNAMIC_DRAW);
      this.figMaleVao = this._createFigVao(maleGeo, this.figInstVboM);
      this.figMaleShadowVao = this._createFigVao(maleShadowGeo, this.figInstVboM);

      const distant = buildDistantCitizen();
      this.distantVao = this._createFigVao(distant, this.figInstVboM);
      this.distantIndexCount = distant.indexCount;
      this.maxHeartInstances = 512;
      this.heartInstData = new Float32Array(this.maxHeartInstances * this.figInstStride);
      this.heartInstVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.heartInstVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.heartInstData.byteLength, gl.DYNAMIC_DRAW);
      this.heartVao = this._createFigVao(heartGeo, this.heartInstVbo);
      this.maxTributeOrbInst = 384;
      this.tributeOrbInstData = new Float32Array(this.maxTributeOrbInst * this.figInstStride);
      this.tributeGlowInstData = new Float32Array(this.maxTributeOrbInst * this.figInstStride);
      this.tributeOrbInstVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tributeOrbInstVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.tributeOrbInstData.byteLength, gl.DYNAMIC_DRAW);
      this.tributeOrbVao = this._createFigVao(tributeOrbGeo, this.tributeOrbInstVbo);
      this.tributeGlowInstVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tributeGlowInstVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.tributeGlowInstData.byteLength, gl.DYNAMIC_DRAW);
      this.tributeGlowVao = this._createFigVao(tributeOrbGeo, this.tributeGlowInstVbo);
      this.maxTributeRingInst = 96;
      this.tributeRingInstData = new Float32Array(this.maxTributeRingInst * this.figInstStride);
      this.tributeRingInstVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.tributeRingInstVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.tributeRingInstData.byteLength, gl.DYNAMIC_DRAW);
      this.tributeRingVao = this._createFigVao(tributeRingGeo, this.tributeRingInstVbo);

      this.figLoc = {
        vp: gl.getUniformLocation(this.figProg, "u_vp"),
        camPos: gl.getUniformLocation(this.figProg, "u_camPos"),
        time: gl.getUniformLocation(this.figProg, "u_time")
      };

      this.shadowProg = this._link(SHADOW_VS, SHADOW_FS);
      this.shadowLoc = {
        vp: gl.getUniformLocation(this.shadowProg, "u_vp"),
        dims: gl.getUniformLocation(this.shadowProg, "u_dims"),
        heightTex: gl.getUniformLocation(this.shadowProg, "u_heightTex"),
        hGrid: gl.getUniformLocation(this.shadowProg, "u_hGrid"),
        hRange: gl.getUniformLocation(this.shadowProg, "u_hRange")
      };

      // 4c. 3D City Halls & Sacred Rooftop Finials
      this.hallProg = this._link(HALL_VS, HALL_FS);
      this.hallLoc = {
        vp: gl.getUniformLocation(this.hallProg, "u_vp"),
        camPos: gl.getUniformLocation(this.hallProg, "u_camPos"),
        flagColors: ["u_flagField","u_flagStripe","u_flagMark"].map(name=>gl.getUniformLocation(this.hallProg,name)),
        polCol: gl.getUniformLocation(this.hallProg, "u_polCol"),
        faithCol: gl.getUniformLocation(this.hallProg, "u_faithCol"),
        tributePulse: gl.getUniformLocation(this.hallProg, "u_tributePulse"),
        tributeCol: gl.getUniformLocation(this.hallProg, "u_tributeCol"),
        time: gl.getUniformLocation(this.hallProg, "u_time")
      };
      this.hallInstData = new Float32Array(this.figInstStride);
      this.hallInstVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.hallInstVbo);
      gl.bufferData(gl.ARRAY_BUFFER, this.hallInstData.byteLength, gl.DYNAMIC_DRAW);

      this.hallMeshes = [];
      for (let i = 0; i < 6; i++) {
        const geo = buildCityHallGeometry(i);
        this.hallMeshes.push({
          vao: this._createFigVao(geo, this.hallInstVbo),
          indexCount: geo.indexCount,
          topY: geo.topY,
          finialZ: geo.finialZ || 0
        });
      }

      const finialKeys = ["solari", "aetheri", "verdant", "vesper", "secular"];
      this.finialMeshes = finialKeys.map((key) => {
        const geo = buildFaithFinialGeometry(key);
        return {
          vao: this._createFigVao(geo, this.hallInstVbo),
          indexCount: geo.indexCount
        };
      });
      this.hallPolRgb = [];
      this.hallFaithRgb = [];

      gl.bindVertexArray(null);
      gl.enable(gl.BLEND);
    }

    _writeGhostLook(buf, o, personId, snap, isFemale) {
      const age = (snap && snap.age) || 0;
      buf[o + 14] = lookSeedFor(personId || 0);
      buf[o + 15] = clamp((age - 58) / 24, 0, 1);
      buf[o + 16] = clamp((15 - age) / 13, 0, 1);
      buf[o + 17] = isFemale ? 2 : 1;
      buf[o + 18] = 0;
      buf[o + 19] = 0;
      buf[o + 20] = 0;
      buf[o + 21] = 0;
    }

    _createFigVao(geo, instVbo) {
      const gl = this.gl;
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      const meshVbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, meshVbo);
      gl.bufferData(gl.ARRAY_BUFFER, geo.vertices, gl.STATIC_DRAW);
      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geo.indices, gl.STATIC_DRAW);

      const fPos = gl.getAttribLocation(this.figProg, "a_pos");
      const fNrm = gl.getAttribLocation(this.figProg, "a_nrm");
      const fPart = gl.getAttribLocation(this.figProg, "a_part");
      gl.enableVertexAttribArray(fPos);
      gl.vertexAttribPointer(fPos, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(fNrm);
      gl.vertexAttribPointer(fNrm, 3, gl.FLOAT, false, 28, 12);
      gl.enableVertexAttribArray(fPart);
      gl.vertexAttribPointer(fPart, 1, gl.FLOAT, false, 28, 24);

      gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
      const instStrideBytes = this.figInstStride * 4;
      const fIPos = gl.getAttribLocation(this.figProg, "a_iPos");
      const fICol = gl.getAttribLocation(this.figProg, "a_iColor");
      const fIMeta = gl.getAttribLocation(this.figProg, "a_iMeta");
      const fIWalk = gl.getAttribLocation(this.figProg, "a_iWalk");
      const fILook = gl.getAttribLocation(this.figProg, "a_iLook");
      const fIPose = gl.getAttribLocation(this.figProg, "a_iPose");
      gl.enableVertexAttribArray(fIPos);
      gl.vertexAttribPointer(fIPos, 4, gl.FLOAT, false, instStrideBytes, 0);
      gl.vertexAttribDivisor(fIPos, 1);
      gl.enableVertexAttribArray(fICol);
      gl.vertexAttribPointer(fICol, 4, gl.FLOAT, false, instStrideBytes, 16);
      gl.vertexAttribDivisor(fICol, 1);
      gl.enableVertexAttribArray(fIMeta);
      gl.vertexAttribPointer(fIMeta, 4, gl.FLOAT, false, instStrideBytes, 32);
      gl.vertexAttribDivisor(fIMeta, 1);
      if (fIWalk >= 0) {
        gl.enableVertexAttribArray(fIWalk);
        gl.vertexAttribPointer(fIWalk, 2, gl.FLOAT, false, instStrideBytes, 48);
        gl.vertexAttribDivisor(fIWalk, 1);
      }
      if (fILook >= 0) {
        gl.enableVertexAttribArray(fILook);
        gl.vertexAttribPointer(fILook, 4, gl.FLOAT, false, instStrideBytes, 56);
        gl.vertexAttribDivisor(fILook, 1);
      }
      if (fIPose >= 0) {
        gl.enableVertexAttribArray(fIPose);
        gl.vertexAttribPointer(fIPose, 4, gl.FLOAT, false, instStrideBytes, 72);
        gl.vertexAttribDivisor(fIPose, 1);
      }
      return vao;
    }

    _initLandscape() {
      const gl = this.gl;
      this.landProg = this._link(LANDSCAPE_VS,LANDSCAPE_FS);
      this.landVP = gl.getUniformLocation(this.landProg,"vp");
      this.landEye = gl.getUniformLocation(this.landProg,"eye");
      this.landTree = gl.getUniformLocation(this.landProg,"treeCanopy");
      this.landMeshes = {};
      for (const [key, verts] of Object.entries(landscapeShapes())) {
        const vao=gl.createVertexArray(), buffer=gl.createBuffer();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER,verts,gl.STATIC_DRAW);
        for(let i=0;i<2;i++) {
          gl.enableVertexAttribArray(i);
          gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12);
        }
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        for(let i=0;i<4;i++) {
          gl.enableVertexAttribArray(i+2);
          gl.vertexAttribPointer(i+2,3,gl.FLOAT,false,48,i*12);
          gl.vertexAttribDivisor(i+2,1);
        }
        this.landMeshes[key]={vao,buffer,vertices:verts.length/6};
      }
      gl.bindVertexArray(null);
      this.landMap=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,this.landMap);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    }

    _uploadLandscape(sim) {
      const gl=this.gl, data=landscapeInstances(sim);
      const w=1536,h=1024, sx=w/sim.worldW, sz=h/sim.worldD;
      // Bake shore distance, contact shade, bridge approaches and flow direction with smooth confluence fillets.
      const map=new Uint8Array(w*h*4).fill(255);
      const distBuf=new Float32Array(w*h).fill(1e9);
      const flowX=new Float32Array(w*h);
      const flowZ=new Float32Array(w*h);
      const smin=(a,b,k)=>{const u=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-u*u*k*0.25;};
      for(const river of sim.watershed.rivers) {
        const along=river.vertical?sz:sx, across=river.vertical?sx:sz;
        const alongLim=river.vertical?h:w, limit=river.vertical?w:h;
        const padStart=river.joinEnd==="start"?96:0;
        const padEnd=river.joinEnd==="end"?96:0;
        const iMin=Math.max(0,Math.floor((river.start-padStart)*along));
        const iMax=Math.min(alongLim-1,Math.ceil((river.end+padEnd)*along));
        for(let i=iMin;i<=iMax;i++) {
          const u=(i+0.5)/along;
          const t=clamp(Math.round(u),river.start,river.end);
          const center=river.center[t], half=river.half[t];
          const before=Math.max(river.start,t-16), after=Math.min(river.end,t+16);
          const slope=(river.center[after]-river.center[before])/(after-before);
          // Both tributaries run toward the central river.
          const angle=river.vertical ? Math.atan(slope) : (river.start === 0 ? 1 : -1)*Math.PI/2-Math.atan(slope);
          const dirX=Math.sin(angle), dirZ=Math.cos(angle);
          const capDelta=u<river.start?(river.start-u):(u>river.end?(u-river.end):0);
          const lo=Math.max(0,Math.floor((center-half-128)*across));
          const hi=Math.min(limit,Math.ceil((center+half+128)*across));
          for(let j=lo;j<hi;j++) {
            const px=river.vertical?i*w+j:j*w+i;
            const dPerp=Math.abs((j+0.5)/across-center);
            const d=capDelta>0 ? (Math.hypot(capDelta,dPerp)-half) : (dPerp-half);
            distBuf[px]=distBuf[px]>1e8 ? d : smin(distBuf[px],d,44);
            if(d<84) {
              const fw=Math.exp(-Math.max(0,d+42)/26);
              flowX[px]+=dirX*fw;
              flowZ[px]+=dirZ*fw;
            }
          }
        }
      }
      for(let p=0;p<w*h;p++) {
        if(distBuf[p]<1e8) {
          const idx=4*p;
          map[idx]=clamp(Math.round(distBuf[p]+128),0,255);
          if(flowX[p] || flowZ[p]) {
            const ang=Math.atan2(flowX[p],flowZ[p]);
            map[idx+3]=clamp(Math.round(255*(0.5+ang/(2*Math.PI))),0,255);
          }
        }
      }
      for(const b of sim.watershed.bridges) {
        const rx=b.vertical?230:58,rz=b.vertical?58:230;
        for(let j=Math.max(0,Math.floor((b.z-rz)*sz));j<Math.min(h,(b.z+rz)*sz);j++) {
          for(let i=Math.max(0,Math.floor((b.x-rx)*sx));i<Math.min(w,(b.x+rx)*sx);i++) {
            const dx=(i+0.5)/sx-b.x,dz=(j+0.5)/sz-b.z;
            const u=b.vertical?dx:dz, v=b.vertical?dz:dx, idx=4*(j*w+i);
            const d=Math.max(0,Math.abs(u)-b.span);
            const bend=0.13*d*Math.sin(d*0.022+b.t+Math.sign(u));
            const width=12+11*Math.exp(-d/33);
            map[idx+2]=Math.min(map[idx+2],Math.max(0,Math.floor(255*((Math.abs(v-bend)-width+5)/11+d*d/18000))));
            if(Math.abs(u)<b.span) map[idx+1]=Math.min(map[idx+1],Math.round(146+109*clamp((Math.abs(v+3)-22)/6,0,1)));
          }
        }
      }
      for(const [key,list] of Object.entries(data)) {
        const mesh=this.landMeshes[key];
        mesh.instances=new Float32Array(list);
        mesh.visible=new Float32Array(list.length);
        const close=this.landMeshes[key+"Near"];
        if(close) close.visible=new Float32Array(list.length);
        const mid=this.landMeshes[key+"Mid"];
        if(mid) mid.visible=new Float32Array(list.length);
        if (key!=="stone" && key!=="fir" && key!=="crown") continue;
        for(let i=0;i<list.length;i+=12) {
          if(list[i+3]<2) continue;
          const x=(list[i]-list[i+4]*0.65)*sx,z=(list[i+2]-list[i+4]*0.34)*sz;
          const r=Math.ceil((list[i+3]+list[i+4]*0.45)*sx);
          for(let v=Math.max(0,Math.floor(z-r));v<Math.min(h,z+r);v++)
            for(let u=Math.max(0,Math.floor(x-r));u<Math.min(w,x+r);u++) {
              const idx=4*(v*w+u)+1;
              map[idx]=Math.min(map[idx],Math.floor(142+113*((u-x)**2+(v-z)**2)/(r*r)));
            }
        }
      }
      gl.bindTexture(gl.TEXTURE_2D,this.landMap);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,map);
    }

    _drawLandscape() {
      const gl=this.gl;
      gl.useProgram(this.landProg);
      gl.uniformMatrix4fv(this.landVP,false,this.vp);
      gl.uniform3fv(this.landEye,this.camPos);
      const m=this.vp;
      const draw=(mesh,size)=>{
        if(!size) return;
        gl.bindVertexArray(mesh.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,mesh.buffer);
        gl.bufferData(gl.ARRAY_BUFFER,mesh.visible,gl.STREAM_DRAW,0,size);
        gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.vertices,size/12);
      };
      // Reuse packed arrays. Avoid submitting any high-detail geometry outside
      // the frustum, and never build individual draw calls for trees or rocks.
      for(const [key,mesh] of Object.entries(this.landMeshes)) {
        if(!mesh.instances || (key==="tuft" && this.camPos[1]>620)) continue;
        const src=mesh.instances, close=this.landMeshes[key+"Near"];
        const mid=this.landMeshes[key+"Mid"];
        let nearSize=0, midSize=0, farSize=0;
        for(let i=0;i<src.length;i+=12) {
          const x=src[i],y=src[i+1],z=src[i+2];
          const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
          const radius=Math.max(src[i+3],src[i+4],src[i+5]);
          if(depth < -2*radius || (src[i+11] && depth>src[i+11])) continue;
          const bound=depth+radius*7;
          if(Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])>bound ||
             Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])>bound) continue;
          const near=close && radius*this.focalPx > (key==="trunk"?12:18)*depth;
          const medium=!near && mid && radius*this.focalPx > 5*depth;
          const dst=near?close.visible:medium?mid.visible:mesh.visible;
          const start=near?nearSize:medium?midSize:farSize;
          for(let k=0;k<12;k++) dst[start+k]=src[i+k];
          if(near) nearSize+=12; else if(medium) midSize+=12; else farSize+=12;
        }
        gl.uniform1i(this.landTree,key==="fir" || key==="crown" ? 1 : 0);
        draw(mesh,farSize);
        draw(mid,midSize);
        draw(close,nearSize);
      }
      gl.bindVertexArray(null);
    }

    _syncTerrainGpu(sim) {
      if (!sim || !sim.terrainGrid || this.terrainVersion === sim.terrainVersion) return;
      const gl = this.gl;
      gl.bindVertexArray(this.plateVao);
      const plateGeo = buildPlateGeometry(sim);
      this.plateIndexCount = plateGeo.indexCount;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.plateVbo);
      gl.bufferData(gl.ARRAY_BUFFER, plateGeo.vertices, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.plateIbo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, plateGeo.indices, gl.STATIC_DRAW);

      const cols = sim.terrainCols;
      const rows = sim.terrainRows;
      const texData = new Uint8Array(cols * rows * 4);
      const minY = sim.terrainMinY;
      const range = Math.max(1e-3, sim.terrainMaxY - minY);
      const grid = sim.terrainGrid;
      for (let i = 0; i < cols * rows; i++) {
        const norm = clamp((grid[i] - minY) / range, 0, 1);
        const q = Math.round(norm * 65535);
        const o = i * 4;
        texData[o] = (q >> 8) & 255;
        texData[o + 1] = q & 255;
        texData[o + 2] = 0;
        texData[o + 3] = 255;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, texData);
      this._uploadLandscape(sim);
      this.terrainVersion = sim.terrainVersion;
    }

    adaptResolution(fps) {
      // Require sustained pressure and recover slowly to avoid oscillation.
      if (document.hidden || fps < 2) this.scaleSamples = 0;
      else if (fps < 35) this.scaleSamples = Math.min(0, this.scaleSamples) - 1;
      else if (fps >= 55) this.scaleSamples = Math.max(0, this.scaleSamples) + 1;
      else this.scaleSamples = 0;
      if (this.scaleSamples > -4 && this.scaleSamples < 10) return;
      const scale = clamp(this.renderScale + (this.scaleSamples < 0 ? -0.12 : 0.06), 0.64, 1);
      this.scaleSamples = 0;
      if (scale === this.renderScale) return;
      this.renderScale = scale;
      this._resizeScene();
    }

    _resizeScene() {
      const scale = this.dpr * this.renderScale;
      this.canvas.width = Math.round(this.viewW * scale);
      this.canvas.height = Math.round(this.viewH * scale);
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      this.viewW = Math.max(200, Math.floor(rect.width || window.innerWidth));
      this.viewH = Math.max(200, Math.floor(rect.height || window.innerHeight));
      this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      const w = Math.floor(this.viewW * this.dpr);
      const h = Math.floor(this.viewH * this.dpr);
      this._resizeScene();

      if (this.labelCanvas) {
        this.labelCanvas.width = w;
        this.labelCanvas.height = h;
      }
      this._updateCamera();
    }

    setUserInteracting(active) {
      this.userInteracting = Boolean(active);
    }

    _wrapAngle(a) {
      const twoPi = Math.PI * 2;
      let r = a;
      while (r > Math.PI) r -= twoPi;
      while (r < -Math.PI) r += twoPi;
      return r;
    }

    _syncCamGoals() {
      this._goalX = this.targetX;
      this._goalY = this.targetY;
      this._goalZ = this.targetZ;
      this._goalYaw = this.yaw;
      this._goalPitch = this.pitch;
      this._goalDist = this.distance;
      this._camGoalsInit = true;
    }

    trackTarget(tx, tz, dt = 1 / 60, rate = 4.5) {
      if (!this._camGoalsInit) this._syncCamGoals();
      const sDt = clamp(dt || 0.016, 0.001, 0.05);
      const k = 1 - Math.exp(-sDt * rate);
      this._goalX += (tx - this._goalX) * k;
      this._goalZ += (tz - this._goalZ) * k;
      const desiredY = this.sim && this.sim.getTerrainHeight ? this.sim.getTerrainHeight(this._goalX, this._goalZ) : this._goalY;
      this._goalY += (desiredY - this._goalY) * k;
    }

    resetView() {
      this.camAnim = null;
      this.autoSpin = true;
      this.curSpinSpeed = this.spinSpeed;
      this.targetX = this.sim.worldW * 0.5;
      this.targetZ = this.sim.worldD * 0.5;
      this.targetY = this.sim.getTerrainHeight ? this.sim.getTerrainHeight(this.targetX, this.targetZ) : 0;
      this.yaw = 0.52;
      this.pitch = 0.21;
      this.distance = Math.max(2200, Math.hypot(this.sim.worldW, this.sim.worldD) * 0.68);
      this._hallFramingInit = false;
      this._terrClearInit = false;
      this._syncCamGoals();
      this._updateCamera(true);
    }

    _getEdgeInwardYaw(tx, tz, preferredYaw, dist) {
      if (!this.sim || dist >= 1600) return preferredYaw;
      const W = this.sim.worldW;
      const D = this.sim.worldD;
      const nx = (tx - W * 0.5) / (W * 0.5);
      const nz = (tz - D * 0.5) / (D * 0.5);
      const radial = Math.hypot(nx, nz);
      if (radial < 0.20) return preferredYaw;

      const twoPi = Math.PI * 2;
      // Camera sits at target + (sin(yaw), cos(yaw)) * dist, so yaw toward (nx, nz) places camera on the outer side facing INWARD across the crowd
      const inwardYaw = Math.atan2(nx, nz);
      let diff = preferredYaw - inwardYaw;
      while (diff > Math.PI) diff -= twoPi;
      while (diff < -Math.PI) diff += twoPi;

      // Tighter inward cone farther from center: +-72 deg near inner ring -> +-45 deg at mid cities -> +-16 deg at corner cities & borders
      const t = clamp((radial - 0.20) / 0.68, 0, 1);
      const maxCone = lerp(1.25, 0.28, t);
      const clampedYaw = inwardYaw + clamp(diff, -maxCone, maxCone);
      let delta = clampedYaw - preferredYaw;
      while (delta > Math.PI) delta -= twoPi;
      while (delta < -Math.PI) delta += twoPi;
      return preferredYaw + delta;
    }

    // Evaluate sightlines once at shot selection, outside the per-frame draw path.
    composeDirectorShot(point, shot, preferred) {
      const sim = this.sim;
      const x=point.x, z=point.z, y=sim.getTerrainHeight(x,z)+shot.lift;
      const distance=shot.distance;
      let bestCost=Infinity, yaw=preferred, pitch=shot.pitch;
      const offsets = distance>1600 ? [0] : [0,0.55,-0.55,1.20,-1.20,2.15,-2.15,Math.PI];
      for (const turn of offsets) {
        const angle = preferred + turn, dx=Math.sin(angle), dz=Math.cos(angle);
        const reach = distance*Math.cos(shot.pitch);
        let slope = Math.tan(shot.pitch);
        for (let t=18;t<reach;t+=22) {
          const h=sim.getTerrainHeight(x+t*dx,z+t*dz);
          slope=Math.max(slope,(h+5-y)/t);
        }
        for (const hall of sim.hotspots) {
          const hx=hall.x-x,hz=hall.z-z;
          const along=hx*dx+hz*dz;
          if (along<36 || along>reach || Math.abs(hx*dz-hz*dx)>hall.hallRadius) continue;
          const roof=sim.getTerrainHeight(hall.x,hall.z)+this.hallMeshes[hall.id].topY*46;
          slope=Math.max(slope,(roof-y)/Math.max(18,along-26));
        }
        if (distance<850) {
          for (const key of ["fir","crown","stone"]) {
            const props=this.landMeshes[key]?.instances;
            if (!props) continue;
            for (let i=0;i<props.length;i+=12) {
              const px=props[i]-x, pz=props[i+2]-z;
              const along=px*dx+pz*dz;
              if (along<10 || along>reach || Math.abs(px*dz-pz*dx)>props[i+3]+4) continue;
              slope=Math.max(slope,(props[i+1]+props[i+4]+4-y)/along);
            }
          }
        }
        const required=Math.atan(slope);
        const outside=Math.max(0,-x-dx*reach,x+dx*reach-sim.worldW,-z-dz*reach,z+dz*reach-sim.worldD);
        const cost=(required-shot.pitch)*5 + Math.abs(turn)*0.14 + outside/distance*1.6;
        if (cost<bestCost) {
          bestCost=cost;
          yaw=angle;
          pitch=clamp(required,shot.pitch,1.40);
        }
      }
      shot.pitch=pitch;
      return {targetX:x,targetY:y,targetZ:z,distance,pitch,yaw};
    }

    trackDirectorShot(point,shot,dt,spin,rise) {
      const height=this.sim.getTerrainHeight(point.x,point.z)+shot.lift;
      const k=1-Math.exp(-dt*7);
      if (this.camAnim) {
        const flight=this.camAnim;
        flight.toX+=k*(point.x-flight.toX);
        flight.toY+=k*(height-flight.toY);
        flight.toZ+=k*(point.z-flight.toZ);
        return;
      }
      this._goalX+=k*(point.x-this._goalX);
      this._goalY+=k*(height-this._goalY);
      this._goalZ+=k*(point.z-this._goalZ);
      this._goalYaw+=spin*dt;
      // Keep crane moves below the 22-degree half FOV unless clearance requires more.
      this._goalPitch=shot.pitch+rise*Math.max(0,0.24-shot.pitch);
      this._goalDist=shot.distance*(1+rise*0.56);
    }

    flyTo(opts = {}) {
      if (!this._camGoalsInit) this._syncCamGoals();
      const twoPi = Math.PI * 2;
      const toX = opts.targetX !== undefined ? opts.targetX : this.targetX;
      const toZ = opts.targetZ !== undefined ? opts.targetZ : this.targetZ;
      const toDist = clamp(opts.distance !== undefined ? opts.distance : this.distance, 160, 7200);
      let toYaw = opts.yaw !== undefined ? opts.yaw : this.yaw;
      if (!opts.directed) toYaw = this._getEdgeInwardYaw(toX, toZ, toYaw, toDist);
      while (toYaw - this.yaw > Math.PI) toYaw -= twoPi;
      while (toYaw - this.yaw < -Math.PI) toYaw += twoPi;
      const toY = opts.targetY !== undefined
        ? opts.targetY
        : (this.sim.getTerrainHeight ? this.sim.getTerrainHeight(toX, toZ) : 0);
      const travelDist = Math.hypot(toX - this.targetX, toZ - this.targetZ);
      const arcLift = Math.min(440, travelDist * 0.20);

      this.camAnim = {
        elapsed: 0,
        duration: opts.duration || 5.2,
        fromX: this.targetX,
        fromY: this.targetY,
        fromZ: this.targetZ,
        fromYaw: this.yaw,
        fromPitch: this.pitch,
        fromDist: this.distance,
        toX,
        toY,
        toZ,
        toYaw,
        toPitch: clamp(opts.pitch !== undefined ? opts.pitch : this.pitch, 0.14, 1.46),
        toDist,
        arcLift
      };
    }

    updateCameraMotion(dt) {
      const sDt = clamp(dt || 0.016, 0.001, 0.05);
      if (!this._camGoalsInit) this._syncCamGoals();
      const targetSpin = this.autoSpin && !this.directed && !this.userInteracting ? this.spinSpeed : 0;
      this.curSpinSpeed += (targetSpin - this.curSpinSpeed) * (1 - Math.exp(-sDt * 2.4));
      const spinDelta = this.directed ? 0 : this.curSpinSpeed * sDt;

      if (this.camAnim) {
        const c = this.camAnim;
        c.fromYaw += spinDelta;
        const spunTo = c.toYaw + spinDelta;
        const edgeTo = this.directed ? spunTo : this._getEdgeInwardYaw(c.toX, c.toZ, spunTo, c.toDist);
        const yawPull = 1 - Math.exp(-sDt * 2.5);
        c.toYaw = spunTo + this._wrapAngle(edgeTo - spunTo) * yawPull;
        c.elapsed += sDt;
        const u = Math.min(1, c.elapsed / c.duration);
        const s5 = u * u * u * (u * (u * 6 - 15) + 10);
        const e = s5 * s5 * (3 - 2 * s5);
        this.targetX = lerp(c.fromX, c.toX, e);
        this.targetY = lerp(c.fromY, c.toY, e);
        this.targetZ = lerp(c.fromZ, c.toZ, e);
        this.yaw = lerp(c.fromYaw, c.toYaw, e);
        this.pitch = lerp(c.fromPitch, c.toPitch, e);
        this.distance = lerp(c.fromDist, c.toDist, e) + Math.sin(e * Math.PI) * c.arcLift;
        this._syncCamGoals();
        if (u >= 1) {
          this.camAnim = null;
        }
      } else {
        this._goalYaw += spinDelta;
        if (!this.directed && !this.userInteracting && this._goalDist < 1600) {
          const edgeBlend = clamp((1600 - this._goalDist) / 400, 0, 1);
          const edgeYaw = this._getEdgeInwardYaw(this._goalX, this._goalZ, this._goalYaw, this._goalDist);
          this._goalYaw += this._wrapAngle(edgeYaw - this._goalYaw) * (1 - Math.exp(-sDt * 1.8)) * edgeBlend;
        }
        const kPos = 1 - Math.exp(-sDt * 10.5);
        const kRot = 1 - Math.exp(-sDt * 12.0);
        const kDist = 1 - Math.exp(-sDt * 9.5);
        this.targetX += (this._goalX - this.targetX) * kPos;
        this.targetY += (this._goalY - this.targetY) * kPos;
        this.targetZ += (this._goalZ - this.targetZ) * kPos;
        this.yaw += this._wrapAngle(this._goalYaw - this.yaw) * kRot;
        this.pitch += (this._goalPitch - this.pitch) * kRot;
        this.distance += (this._goalDist - this.distance) * kDist;
      }
      this._updateCamera(false, sDt);
    }

    orbit(dx, dy) {
      if (!this._camGoalsInit) this._syncCamGoals();
      this.camAnim = null;
      this._goalYaw -= dx * 0.0055;
      this._goalPitch = clamp(this._goalPitch + dy * 0.0055, 0.12, 1.48);
    }

    pan(dx, dy) {
      if (!this._camGoalsInit) this._syncCamGoals();
      this.camAnim = null;
      const scale = this._goalDist * 0.00115;
      const rx = this.camRight[0];
      const rz = this.camRight[2];
      // Horizontal forward flattened on XZ plate so panning never dives underground
      let fx = this.camForward[0];
      let fz = this.camForward[2];
      const flen = Math.hypot(fx, fz) || 1;
      fx /= flen;
      fz /= flen;
      this._goalX += (-rx * dx + fx * dy) * scale;
      this._goalZ += (-rz * dx + fz * dy) * scale;
      if (this.sim.getTerrainHeight) {
        this._goalY = this.sim.getTerrainHeight(this._goalX, this._goalZ);
      }
    }

    zoomBy(factor) {
      if (!this._camGoalsInit) this._syncCamGoals();
      this.camAnim = null;
      this._goalDist = clamp(this._goalDist / factor, 150, 7200);
    }

    followAgent(agent, dt = 1 / 60) {
      if (!agent || !agent.alive) return;
      if (!this._camGoalsInit) this._syncCamGoals();
      const sDt = clamp(dt || 0.016, 0.001, 0.05);
      this.camAnim = null;
      if (this._goalDist > 520) {
        this._goalDist += (360 - this._goalDist) * (1 - Math.exp(-sDt * 4.0));
      }
      if (!this.userInteracting) {
        const edgeYaw = this._getEdgeInwardYaw(agent.x, agent.z, this._goalYaw, this._goalDist);
        this._goalYaw += this._wrapAngle(edgeYaw - this._goalYaw) * (1 - Math.exp(-sDt * 3.5));
        if (this._goalPitch > 0.19) {
          this._goalPitch += (0.18 - this._goalPitch) * (1 - Math.exp(-sDt * 3.2));
        }
      }
      const rightShift = this._goalDist * 0.06;
      const gy = this.sim.getTerrainHeight ? this.sim.getTerrainHeight(agent.x, agent.z) : 0;
      const desiredX = agent.x + this.camRight[0] * rightShift;
      const desiredY = gy + (agent.height || 22) * 0.5;
      const desiredZ = agent.z + this.camRight[2] * rightShift;
      const kFollow = 1 - Math.exp(-sDt * 6.5);
      this._goalX += (desiredX - this._goalX) * kFollow;
      this._goalY += (desiredY - this._goalY) * kFollow;
      this._goalZ += (desiredZ - this._goalZ) * kFollow;
    }

    _updateCamera(instant = false, stepDt = null) {
      const cp = Math.cos(this.pitch);
      const sp = Math.sin(this.pitch);
      const cy = Math.cos(this.yaw);
      const sy = Math.sin(this.yaw);

      const ox = cp * sy;
      const oy = sp;
      const oz = cp * cy;

      const fx = -ox;
      const fy = -oy;
      const fz = -oz;
      this.camForward[0] = fx;
      this.camForward[1] = fy;
      this.camForward[2] = fz;

      const rx = cy;
      const ry = 0;
      const rz = -sy;
      this.camRight[0] = rx;
      this.camRight[1] = ry;
      this.camRight[2] = rz;

      const ux = ry * fz - rz * fy;
      const uy = rz * fx - rx * fz;
      const uz = rx * fy - ry * fx;
      this.camUp[0] = ux;
      this.camUp[1] = uy;
      this.camUp[2] = uz;

      const aspect = this.viewW / Math.max(1, this.viewH);
      const f = 1.0 / Math.tan(this.fov * 0.5);
      this.focalPx = (this.viewH * 0.5) * f;

      const smooth01 = (t) => {
        const c = clamp(t, 0, 1);
        return c * c * (3 - 2 * c);
      };

      let reqLiftY = 0;
      let reqPullD = 0;
      const obliqueBlend = clamp((0.55 - this.pitch) / 0.12, 0, 1);
      if (obliqueBlend > 0.001 && this.sim && this.sim.hotspots && this.hallMeshes && this.hallMeshes.length) {
        const baseCamX = this.targetX + ox * this.distance;
        let baseCamY = this.targetY + oy * this.distance;
        const baseCamZ = this.targetZ + oz * this.distance;
        if (this.sim.getTerrainHeight) {
          const minBaseY = this.sim.getTerrainHeight(baseCamX, baseCamZ) + 28;
          if (baseCamY < minBaseY) baseCamY = minBaseY;
        }
        const HALL_SCALE = 46;
        const FINIAL_MARGIN = 30;
        const MAX_TOP_NDC = 0.84;
        const k = MAX_TOP_NDC / f;
        for (let i = 0; i < this.sim.hotspots.length; i++) {
          const spot = this.sim.hotspots[i];
          const mesh = this.hallMeshes[i % this.hallMeshes.length];
          if (!mesh) continue;
          const hy = this.sim.getTerrainHeight ? this.sim.getTerrainHeight(spot.x, spot.z) : 0;
          const facing = this._getHallFacing(i);

          const mx = spot.x;
          const my = hy + mesh.topY * HALL_SCALE * 0.45;
          const mz = spot.z;
          const mdx = mx - baseCamX;
          const mdy = my - baseCamY;
          const mdz = mz - baseCamZ;
          const mzCam = mdx * fx + mdy * fy + mdz * fz;
          if (mzCam <= 28 || mzCam > 1550) continue;
          const mxCam = mdx * rx + mdy * ry + mdz * rz;
          const myCam = mdx * ux + mdy * uy + mdz * uz;
          const ndcX = (mxCam * (f / aspect)) / mzCam;
          const ndcYMid = (myCam * f) / mzCam;
          const zWeight = smooth01((mzCam - 28) / 92) * smooth01((1550 - mzCam) / 300);
          const vWeight = smooth01((ndcYMid + 1.25) / 0.33);
          const hWeight = smooth01((1.18 - Math.abs(ndcX)) / 0.38);
          const visWeight = zWeight * vWeight * hWeight;
          if (visWeight <= 0.0005) continue;

          const ax = spot.x + (mesh.finialZ || 0) * Math.sin(facing) * HALL_SCALE;
          const ay = hy - 1.5 + mesh.topY * HALL_SCALE + FINIAL_MARGIN;
          const az = spot.z + (mesh.finialZ || 0) * Math.cos(facing) * HALL_SCALE;
          const adx = ax - baseCamX;
          const ady = ay - baseCamY;
          const adz = az - baseCamZ;
          const vz = adx * fx + ady * fy + adz * fz;
          const vy = adx * ux + ady * uy + adz * uz;
          if (vz <= 18) continue;
          const excess = vy - vz * k;
          if (excess > 0) {
            const denom = Math.max(0.25, cp + sp * k);
            const scaledExcess = excess * visWeight * obliqueBlend;
            const needLift = Math.min(160, scaledExcess / denom);
            const remExcess = Math.max(0, scaledExcess - needLift * denom);
            const needPull = remExcess > 0 ? Math.min(320, remExcess / Math.max(0.15, k)) : 0;
            if (needLift > reqLiftY) reqLiftY = needLift;
            if (needPull > reqPullD) reqPullD = needPull;
          }
        }
      }

      const nowMs = (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now();
      const dt = stepDt !== null
        ? clamp(stepDt, 0.001, 0.05)
        : clamp(this._hallFramingAt != null ? (nowMs - this._hallFramingAt) * 0.001 : 0.016, 0.001, 0.05);
      if (instant || !this._hallFramingInit) {
        this._hallLiftY = reqLiftY;
        this._hallPullD = reqPullD;
        this._hallFramingInit = true;
      } else {
        const alpha = 1 - Math.exp(-3.2 * dt);
        this._hallLiftY = (this._hallLiftY || 0) + (reqLiftY - (this._hallLiftY || 0)) * alpha;
        this._hallPullD = (this._hallPullD || 0) + (reqPullD - (this._hallPullD || 0)) * alpha;
      }
      this._hallFramingAt = nowMs;

      const effDist = this.distance + (this._hallPullD || 0);
      const camX = this.targetX + ox * effDist;
      const camZ = this.targetZ + oz * effDist;
      const rawCamY = this.targetY + oy * effDist;
      let terrClear = 0;
      if (this.sim && this.sim.getTerrainHeight) {
        const minCamY = this.sim.getTerrainHeight(camX, camZ) + 28;
        terrClear = Math.max(0, minCamY - rawCamY);
      }
      if (instant || !this._terrClearInit) {
        this._smoothTerrClear = terrClear;
        this._terrClearInit = true;
      } else {
        this._smoothTerrClear = (this._smoothTerrClear || 0) + (terrClear - (this._smoothTerrClear || 0)) * (1 - Math.exp(-6.0 * dt));
      }
      const camY = rawCamY + (this._smoothTerrClear || 0) + (this._hallLiftY || 0);
      this.camPos[0] = camX;
      this.camPos[1] = camY;
      this.camPos[2] = camZ;

      const nf = 1.0 / (this.near - this.far);
      const p00 = f / aspect;
      const p11 = f;
      const p22 = (this.far + this.near) * nf;
      const p32 = 2 * this.far * this.near * nf;

      const bx = -fx;
      const by = -fy;
      const bz = -fz;
      const tx = -(rx * camX + ry * camY + rz * camZ);
      const ty = -(ux * camX + uy * camY + uz * camZ);
      const tz = -(bx * camX + by * camY + bz * camZ);

      const vp = this.vp;
      vp[0] = p00 * rx;  vp[4] = p00 * ry;  vp[8]  = p00 * rz;  vp[12] = p00 * tx;
      vp[1] = p11 * ux;  vp[5] = p11 * uy;  vp[9]  = p11 * uz;  vp[13] = p11 * ty;
      vp[2] = p22 * bx;  vp[6] = p22 * by;  vp[10] = p22 * bz;  vp[14] = p22 * tz + p32;
      vp[3] = -bx;       vp[7] = -by;       vp[11] = -bz;       vp[15] = -tz;
    }

    worldToScreen(wx, wy, wz) {
      const vp = this.vp;
      const clipX = vp[0] * wx + vp[4] * wy + vp[8]  * wz + vp[12];
      const clipY = vp[1] * wx + vp[5] * wy + vp[9]  * wz + vp[13];
      const clipW = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
      if (clipW <= 8) {
        return { x: -9999, y: -9999, depth: clipW, visible: false };
      }
      const invW = 1.0 / clipW;
      return {
        x: (clipX * invW * 0.5 + 0.5) * this.viewW,
        y: (0.5 - clipY * invW * 0.5) * this.viewH,
        depth: clipW,
        visible: true
      };
    }

    worldRadiusToScreen(wx, wy, wz, worldR) {
      const vp = this.vp;
      const clipW = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
      return (worldR * this.focalPx) / Math.max(20, clipW);
    }

    pickAgent(sx, sy) {
      const people = this.sim.people;
      let best = null;
      let bestDepth = Infinity;

      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        const h = p.height || 22;
        const rWorld = p.r || 6.5;
        const gy = this.sim.getTerrainHeight ? this.sim.getTerrainHeight(p.x, p.z) : 0;

        const ptMid = this.worldToScreen(p.x, gy + h * 0.45, p.z);
        const ptHead = this.worldToScreen(p.x, gy + h * 0.85, p.z);

        let minDist2 = Infinity;
        let depth = Infinity;
        if (ptMid.visible) {
          const hitR = Math.max(14, (rWorld * 1.25 * this.focalPx) / Math.max(20, ptMid.depth) + 5);
          const d2 = (ptMid.x - sx) * (ptMid.x - sx) + (ptMid.y - sy) * (ptMid.y - sy);
          if (d2 <= hitR * hitR) {
            minDist2 = d2;
            depth = ptMid.depth;
          }
        }
        if (ptHead.visible) {
          const hitR = Math.max(14, (rWorld * 1.15 * this.focalPx) / Math.max(20, ptHead.depth) + 5);
          const d2 = (ptHead.x - sx) * (ptHead.x - sx) + (ptHead.y - sy) * (ptHead.y - sy);
          if (d2 <= hitR * hitR && d2 < minDist2) {
            depth = ptHead.depth;
          }
        }

        if (depth < bestDepth) {
          bestDepth = depth;
          best = p;
        }
      }
      return best;
    }

    _ensureGroundCap(neededQuads) {
      if (neededQuads <= this.maxGroundQuads) return;
      this.maxGroundQuads = Math.max(neededQuads, this.maxGroundQuads * 2);
      this.groundData = new Float32Array(this.maxGroundQuads * 6 * this.groundStride);
      this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.groundVbo);
      this.gl.bufferData(this.gl.ARRAY_BUFFER, this.groundData.byteLength, this.gl.DYNAMIC_DRAW);
    }

    _drawTributePulse(sim, f, t, count) {
      if (!Number.isFinite(f.snap?.tx) || !Number.isFinite(f.snap.tz)) return count;
      const [tr, tg, tb] = hexToRgb01(f.color || "#fbbf24");
      // Soft plaza ground halo around sending temple while extracting tribute
      if (t < 0.56) {
        const sp = t / 0.56;
        const sAlpha = Math.sin(sp * Math.PI);
        if (count < this.maxGroundQuads) {
          this._pushGroundQuad(count++, f.x, 1.2, f.z, 72 - sp * 28, tr, tg, tb, 0.42 * sAlpha, 2);
        }
        if (count < this.maxGroundQuads) {
          this._pushGroundQuad(count++, f.x, 1.2, f.z, 36 + sp * 10, tr, tg, tb, 0.22 * sAlpha, 0);
        }
      }
      // Radiant ground arrival halo on the receiving temple plaza
      if (t >= 0.62 && count < this.maxGroundQuads) {
        const rp = (t - 0.62) / 0.38;
        const rAlpha = Math.sin(rp * Math.PI);
        this._pushGroundQuad(count++, f.snap.tx, 1.2, f.snap.tz, 48 + rp * 64, tr, tg, tb, 0.50 * rAlpha, 2);
        if (count < this.maxGroundQuads) {
          this._pushGroundQuad(count++, f.snap.tx, 1.2, f.snap.tz, 46 * (1 - rp * 0.25), tr, tg, tb, 0.26 * rAlpha, 0);
        }
      }
      return count;
    }

    _pushGroundQuad(idx, x, y, z, halfSize, r, g, b, alpha, kind) {
      if (idx >= this.maxGroundQuads) return;
      const d = this.groundData;
      const o = idx * 60; // 6 verts * 10 floats
      const x0 = x - halfSize;
      const x1 = x + halfSize;
      const z0 = z - halfSize;
      const z1 = z + halfSize;

      // V0 (-1, -1)
      d[o] = x0; d[o + 1] = y; d[o + 2] = z0; d[o + 3] = -1; d[o + 4] = -1; d[o + 5] = r; d[o + 6] = g; d[o + 7] = b; d[o + 8] = alpha; d[o + 9] = kind;
      // V1 (1, -1)
      d[o + 10] = x1; d[o + 11] = y; d[o + 12] = z0; d[o + 13] = 1; d[o + 14] = -1; d[o + 15] = r; d[o + 16] = g; d[o + 17] = b; d[o + 18] = alpha; d[o + 19] = kind;
      // V2 (1, 1)
      d[o + 20] = x1; d[o + 21] = y; d[o + 22] = z1; d[o + 23] = 1; d[o + 24] = 1; d[o + 25] = r; d[o + 26] = g; d[o + 27] = b; d[o + 28] = alpha; d[o + 29] = kind;
      // V3 (-1, -1)
      d[o + 30] = x0; d[o + 31] = y; d[o + 32] = z0; d[o + 33] = -1; d[o + 34] = -1; d[o + 35] = r; d[o + 36] = g; d[o + 37] = b; d[o + 38] = alpha; d[o + 39] = kind;
      // V4 (1, 1)
      d[o + 40] = x1; d[o + 41] = y; d[o + 42] = z1; d[o + 43] = 1; d[o + 44] = 1; d[o + 45] = r; d[o + 46] = g; d[o + 47] = b; d[o + 48] = alpha; d[o + 49] = kind;
      // V5 (-1, 1)
      d[o + 50] = x0; d[o + 51] = y; d[o + 52] = z1; d[o + 53] = -1; d[o + 54] = 1; d[o + 55] = r; d[o + 56] = g; d[o + 57] = b; d[o + 58] = alpha; d[o + 59] = kind;
    }

    _pushGroundQuadGrid(startIdx, x, y, z, halfSize, r, g, b, alpha, kind, segs) {
      if (segs <= 1) {
        this._pushGroundQuad(startIdx, x, y, z, halfSize, r, g, b, alpha, kind);
        return startIdx + 1;
      }
      const d = this.groundData;
      let idx = startIdx;
      for (let iz = 0; iz < segs; iz++) {
        const v0 = -1 + (2 * iz) / segs;
        const v1 = -1 + (2 * (iz + 1)) / segs;
        const z0 = z + v0 * halfSize;
        const z1 = z + v1 * halfSize;
        for (let ix = 0; ix < segs; ix++) {
          if (idx >= this.maxGroundQuads) return idx;
          const u0 = -1 + (2 * ix) / segs;
          const u1 = -1 + (2 * (ix + 1)) / segs;
          const x0 = x + u0 * halfSize;
          const x1 = x + u1 * halfSize;
          const o = idx * 60;
          d[o] = x0; d[o + 1] = y; d[o + 2] = z0; d[o + 3] = u0; d[o + 4] = v0; d[o + 5] = r; d[o + 6] = g; d[o + 7] = b; d[o + 8] = alpha; d[o + 9] = kind;
          d[o + 10] = x1; d[o + 11] = y; d[o + 12] = z0; d[o + 13] = u1; d[o + 14] = v0; d[o + 15] = r; d[o + 16] = g; d[o + 17] = b; d[o + 18] = alpha; d[o + 19] = kind;
          d[o + 20] = x1; d[o + 21] = y; d[o + 22] = z1; d[o + 23] = u1; d[o + 24] = v1; d[o + 25] = r; d[o + 26] = g; d[o + 27] = b; d[o + 28] = alpha; d[o + 29] = kind;
          d[o + 30] = x0; d[o + 31] = y; d[o + 32] = z0; d[o + 33] = u0; d[o + 34] = v0; d[o + 35] = r; d[o + 36] = g; d[o + 37] = b; d[o + 38] = alpha; d[o + 39] = kind;
          d[o + 40] = x1; d[o + 41] = y; d[o + 42] = z1; d[o + 43] = u1; d[o + 44] = v1; d[o + 45] = r; d[o + 46] = g; d[o + 47] = b; d[o + 48] = alpha; d[o + 49] = kind;
          d[o + 50] = x0; d[o + 51] = y; d[o + 52] = z1; d[o + 53] = u0; d[o + 54] = v1; d[o + 55] = r; d[o + 56] = g; d[o + 57] = b; d[o + 58] = alpha; d[o + 59] = kind;
          idx++;
        }
      }
      return idx;
    }

    _pushOrientedGroundQuad(idx, cx, y, cz, ux, uz, halfLen, rad, r, g, b, alpha, kindBase) {
      const ratio = Math.min(85, halfLen / Math.max(0.1, rad));
      const kind = kindBase + ratio;
      const spanL = halfLen + rad;
      const lx = 1 + ratio;
      const px = -uz;
      const pz = ux;
      // Subdivide nearby decals so they follow the bumpy terrain instead of clipping into ridges
      const cam = this.camPos;
      let detail = true;
      if (cam) {
        const cdx = cx - cam[0];
        const cdz = cz - cam[2];
        detail = cdx * cdx + cdz * cdz < 680 * 680;
      }
      let segs = halfLen > 45 ? Math.min(4, Math.ceil(halfLen / 45)) : 1;
      let segsW = 1;
      if (detail) {
        segs = Math.max(segs, Math.min(4, Math.ceil((2 * spanL) / 20)));
        segsW = rad > 11 ? 2 : 1;
      }
      const d = this.groundData;

      for (let k = 0; k < segs; k++) {
        const t0 = -1 + (2 * k) / segs;
        const t1 = -1 + (2 * (k + 1)) / segs;
        const s0 = t0 * spanL;
        const s1 = t1 * spanL;
        const l0 = t0 * lx;
        const l1 = t1 * lx;
        for (let w = 0; w < segsW; w++) {
          if (idx >= this.maxGroundQuads) return idx;
          const v0 = -1 + (2 * w) / segsW;
          const v1 = -1 + (2 * (w + 1)) / segsW;
          const w0 = v0 * rad;
          const w1 = v1 * rad;

          const x0 = cx + ux * s0 + px * w0;
          const z0 = cz + uz * s0 + pz * w0;
          const x1 = cx + ux * s1 + px * w0;
          const z1 = cz + uz * s1 + pz * w0;
          const x2 = cx + ux * s1 + px * w1;
          const z2 = cz + uz * s1 + pz * w1;
          const x3 = cx + ux * s0 + px * w1;
          const z3 = cz + uz * s0 + pz * w1;

          const o = idx * 60;
          d[o] = x0; d[o + 1] = y; d[o + 2] = z0; d[o + 3] = l0; d[o + 4] = v0; d[o + 5] = r; d[o + 6] = g; d[o + 7] = b; d[o + 8] = alpha; d[o + 9] = kind;
          d[o + 10] = x1; d[o + 11] = y; d[o + 12] = z1; d[o + 13] = l1; d[o + 14] = v0; d[o + 15] = r; d[o + 16] = g; d[o + 17] = b; d[o + 18] = alpha; d[o + 19] = kind;
          d[o + 20] = x2; d[o + 21] = y; d[o + 22] = z2; d[o + 23] = l1; d[o + 24] = v1; d[o + 25] = r; d[o + 26] = g; d[o + 27] = b; d[o + 28] = alpha; d[o + 29] = kind;
          d[o + 30] = x0; d[o + 31] = y; d[o + 32] = z0; d[o + 33] = l0; d[o + 34] = v0; d[o + 35] = r; d[o + 36] = g; d[o + 37] = b; d[o + 38] = alpha; d[o + 39] = kind;
          d[o + 40] = x2; d[o + 41] = y; d[o + 42] = z2; d[o + 43] = l1; d[o + 44] = v1; d[o + 45] = r; d[o + 46] = g; d[o + 47] = b; d[o + 48] = alpha; d[o + 49] = kind;
          d[o + 50] = x3; d[o + 51] = y; d[o + 52] = z3; d[o + 53] = l0; d[o + 54] = v1; d[o + 55] = r; d[o + 56] = g; d[o + 57] = b; d[o + 58] = alpha; d[o + 59] = kind;
          idx++;
        }
      }
      return idx;
    }

    _drawGroundQuads(startQuad, quadCount) {
      if (quadCount <= 0) return;
      const gl = this.gl;
      const sim = this.sim;
      gl.useProgram(this.groundProg);
      gl.bindVertexArray(this.groundVao);
      gl.uniformMatrix4fv(this.groundLoc.vp, false, this.vp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
      gl.uniform1i(this.groundLoc.heightTex, 0);
      gl.uniform2f(this.groundLoc.dims, sim.worldW, sim.worldD);
      gl.uniform2f(this.groundLoc.hGrid, sim.terrainCols || 129, sim.terrainRows || 91);
      gl.uniform2f(this.groundLoc.hRange, sim.terrainMinY ?? -20, sim.terrainMaxY ?? 65);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.groundVbo);
      gl.bufferSubData(
        gl.ARRAY_BUFFER,
        startQuad * 6 * 40,
        this.groundData.subarray(startQuad * 6 * this.groundStride, (startQuad + quadCount) * 6 * this.groundStride)
      );
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(-3.0, -6.0);
      gl.drawArrays(gl.TRIANGLES, startQuad * 6, quadCount * 6);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }

    _pushLine(vertIdx, x1, y1, z1, x2, y2, z2, r, g, b, a) {
      if (vertIdx + 2 > this.maxLineVerts) {
        const nextMax = this.maxLineVerts * 2;
        const nextArr = new Float32Array(nextMax * this.lineStride);
        nextArr.set(this.lineData);
        this.lineData = nextArr;
        this.maxLineVerts = nextMax;
        this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.lineVbo);
        this.gl.bufferData(this.gl.ARRAY_BUFFER, this.lineData.byteLength, this.gl.DYNAMIC_DRAW);
      }
      const d = this.lineData;
      const o = vertIdx * 7;
      d[o] = x1; d[o + 1] = y1; d[o + 2] = z1; d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a;
      d[o + 7] = x2; d[o + 8] = y2; d[o + 9] = z2; d[o + 10] = r; d[o + 11] = g; d[o + 12] = b; d[o + 13] = a;
      return vertIdx + 2;
    }

    _pushBracket(vertIdx, x1, y1, z1, x2, y2, z2, topY, r, g, b, a) {
      vertIdx = this._pushLine(vertIdx, x1, y1, z1, x1, topY, z1, r, g, b, a);
      vertIdx = this._pushLine(vertIdx, x1, topY, z1, x2, topY, z2, r, g, b, a);
      vertIdx = this._pushLine(vertIdx, x2, topY, z2, x2, y2, z2, r, g, b, a);
      return vertIdx;
    }

    _drawLines(vertCount) {
      if (vertCount <= 0) return;
      const gl = this.gl;
      gl.useProgram(this.lineProg);
      gl.bindVertexArray(this.lineVao);
      gl.uniformMatrix4fv(this.lineVpLoc, false, this.vp);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.lineVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.lineData.subarray(0, vertCount * this.lineStride));
      gl.drawArrays(gl.LINES, 0, vertCount);
    }

    _healthAnchor(p) {
      const gy = this.sim.getTerrainHeight?.(p.x, p.z) ?? 0;
      const h = (p.height || 22) * (p.sex === "M" ? 1.06 : 0.97);
      const crown = (p.sex === "M" ? 1.03 : 1.07) + 0.13 * clamp((15 - p.age) / 13, 0, 1);
      return this.worldToScreen(p.x, gy + h * crown, p.z);
    }

    _drawHealthPackage(lctx, x, y, sc, pulse, health, alpha = 1) {
      sc *= 1.18;
      // Leave one screen pixel between the pointer and the crown at any zoom.
      y -= 6.6 * sc + 1;
      const r = 5.0 * sc;
      const ptrY = y + r + 1.6 * sc;

      lctx.save();
      lctx.globalAlpha = alpha * (0.86 + 0.14 * pulse);
      lctx.shadowColor = "rgba(4, 8, 20, 0.32)";
      lctx.shadowBlur = 4 * sc;

      // Subtle white pointer nib
      lctx.fillStyle = "#f1f5f9";
      lctx.beginPath();
      lctx.moveTo(x - 1.8 * sc, y + r - 0.5 * sc);
      lctx.lineTo(x + 1.8 * sc, y + r - 0.5 * sc);
      lctx.lineTo(x, ptrY);
      lctx.closePath();
      lctx.fill();

      // Clean white circular badge with hairline rose rim
      const bgGrad = lctx.createLinearGradient(x, y - r, x, y + r);
      bgGrad.addColorStop(0, "#ffffff");
      bgGrad.addColorStop(1, "#f1f5f9");
      lctx.fillStyle = bgGrad;
      lctx.strokeStyle = "rgba(220, 38, 38, 0.34)";
      lctx.lineWidth = Math.max(0.75, 0.85 * sc);
      lctx.beginPath();
      lctx.arc(x, y, r, 0, Math.PI * 2);
      lctx.fill();
      lctx.stroke();
      lctx.shadowBlur = 0;

      // Crisp thin red medical cross
      const arm = 2.35 * sc;
      lctx.strokeStyle = "#dc2626";
      lctx.lineWidth = Math.max(1.2, 1.5 * sc);
      lctx.lineCap = "butt";
      lctx.beginPath();
      lctx.moveTo(x - arm, y);
      lctx.lineTo(x + arm, y);
      lctx.moveTo(x, y - arm);
      lctx.lineTo(x, y + arm);
      lctx.stroke();
      lctx.restore();
    }

    _updateHeatmapField(sim, lens, nowSec) {
      const dt = this.hmLastRenderSec >= 0 ? clamp(nowSec - this.hmLastRenderSec, 0, 0.2) : 0.016;
      this.hmLastRenderSec = nowSec;

      const resetSnap = !this.hmInitialized || this.hmLens !== lens || sim.year < this.hmLastYear;
      this.hmLastYear = sim.year;

      const cols = this.hmCols;
      const rows = this.hmRows;
      const totalCells = cols * rows;
      const catCount = this.hmCatCount;
      const isCategorical = lens === "politics" || lens === "religion" || lens === "morals";

      if (resetSnap || nowSec - this.hmLastSampleSec >= 0.18) {
        this.hmLastSampleSec = nowSec;
        this.hmLens = lens;
        this.hmCurR.fill(0);
        this.hmCurG.fill(0);
        this.hmCurB.fill(0);
        this.hmCurW.fill(0);
        if (isCategorical) this.hmCatCur.fill(0);

        const people = sim.people;
        const n = people.length;
        const invW = cols / sim.worldW;
        const invD = rows / sim.worldD;
        for (let i = 0; i < n; i++) {
          const p = people[i];
          const cx = clamp((p.x * invW) | 0, 0, cols - 1);
          const cz = clamp((p.z * invD) | 0, 0, rows - 1);
          const idx = cz * cols + cx;
          const rgb = getAgentRgb(p, lens);
          this.hmCurR[idx] += rgb[0] / 255;
          this.hmCurG[idx] += rgb[1] / 255;
          this.hmCurB[idx] += rgb[2] / 255;
          this.hmCurW[idx] += 1;
          if (isCategorical) {
            const cat = (lens === "politics" ? p.politics : lens === "religion" ? p.religion : p.moral) | 0;
            if (cat >= 0 && cat < catCount) {
              this.hmCatCur[idx * catCount + cat] += 1;
            }
          }
        }

        if (resetSnap) {
          this.hmEmaR.set(this.hmCurR);
          this.hmEmaG.set(this.hmCurG);
          this.hmEmaB.set(this.hmCurB);
          this.hmEmaW.set(this.hmCurW);
          if (isCategorical) {
            this.hmCatEma.set(this.hmCatCur);
          } else {
            this.hmCatEma.fill(0);
          }
          this.hmInitialized = true;
          return;
        }
      }

      const a = 1 - Math.exp(-dt / 2.0);
      for (let i = 0; i < totalCells; i++) {
        this.hmEmaR[i] += (this.hmCurR[i] - this.hmEmaR[i]) * a;
        this.hmEmaG[i] += (this.hmCurG[i] - this.hmEmaG[i]) * a;
        this.hmEmaB[i] += (this.hmCurB[i] - this.hmEmaB[i]) * a;
        this.hmEmaW[i] += (this.hmCurW[i] - this.hmEmaW[i]) * a;
      }
      if (isCategorical) {
        const catTotal = totalCells * catCount;
        for (let i = 0; i < catTotal; i++) {
          this.hmCatEma[i] += (this.hmCatCur[i] - this.hmCatEma[i]) * a;
        }
      }
    }

    _uploadHeatmapTexture(sim, lens) {
      const gl = this.gl;
      const cols = this.hmCols;
      const rows = this.hmRows;
      const nCells = cols * rows;
      const bytes = this.hmTexBytes;
      const isCategorical = (lens === "politics" || lens === "religion" || lens === "morals") && sim;

      const boostSat = (r, g, b, mult) => {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        return [
          clamp(lum + (r - lum) * mult, 0, 1),
          clamp(lum + (g - lum) * mult, 0, 1),
          clamp(lum + (b - lum) * mult, 0, 1)
        ];
      };

      if (isCategorical) {
        const catCount = this.hmCatCount;
        const ema = this.hmCatEma;
        const tmp = this.hmCatTmp;
        const blur = this.hmCatBlur;
        const palette = (lens === "politics" ? sim.coalitions : lens === "religion" ? sim.religions : sim.morals).map((entry) => hexToRgb01(entry.color));

        // 1 crisp separable [0.20, 0.60, 0.20] blur pass across category counts
        for (let z = 0; z < rows; z++) {
          const rowBase = z * cols;
          for (let x = 0; x < cols; x++) {
            const xL = x > 0 ? x - 1 : 0;
            const xR = x + 1 < cols ? x + 1 : cols - 1;
            const oL = (rowBase + xL) * catCount;
            const oC = (rowBase + x) * catCount;
            const oR = (rowBase + xR) * catCount;
            for (let k = 0; k < catCount; k++) {
              tmp[oC + k] = ema[oL + k] * 0.20 + ema[oC + k] * 0.60 + ema[oR + k] * 0.20;
            }
          }
        }
        for (let z = 0; z < rows; z++) {
          const zU = z > 0 ? z - 1 : 0;
          const zD = z + 1 < rows ? z + 1 : rows - 1;
          for (let x = 0; x < cols; x++) {
            const oU = (zU * cols + x) * catCount;
            const oC = (z * cols + x) * catCount;
            const oD = (zD * cols + x) * catCount;
            for (let k = 0; k < catCount; k++) {
              blur[oC + k] = tmp[oU + k] * 0.20 + tmp[oC + k] * 0.60 + tmp[oD + k] * 0.20;
            }
          }
        }

        const pLen = Math.min(catCount, palette.length);
        for (let i = 0; i < nCells; i++) {
          const cOff = i * catCount;
          const o = i * 4;
          let totalW = 0;
          for (let k = 0; k < pLen; k++) totalW += blur[cOff + k];

          if (totalW <= 0.05) {
            bytes[o] = 0; bytes[o + 1] = 0; bytes[o + 2] = 0; bytes[o + 3] = 0;
            continue;
          }

          // Winner-weighted sharpening (w^2.1) keeps dominant zones distinct with refined architectural tinting
          let sr = 0, sg = 0, sb = 0, sw = 0;
          for (let k = 0; k < pLen; k++) {
            const w = blur[cOff + k];
            if (w <= 1e-4) continue;
            const pw = Math.pow(w / totalW, 2.1);
            const col = palette[k];
            sr += col[0] * pw;
            sg += col[1] * pw;
            sb += col[2] * pw;
            sw += pw;
          }
          const invSw = sw > 1e-6 ? 1 / sw : 0;
          const [cr, cg, cb] = boostSat(sr * invSw, sg * invSw, sb * invSw, 0.92);
          const alpha = clamp(Math.pow(Math.max(0, totalW - 0.05), 0.46) * 0.27, 0, 0.46);
          bytes[o] = Math.min(255, Math.round(cr * 255));
          bytes[o + 1] = Math.min(255, Math.round(cg * 255));
          bytes[o + 2] = Math.min(255, Math.round(cb * 255));
          bytes[o + 3] = Math.min(255, Math.round(alpha * 255));
        }
      } else {
        const buf = this.hmBlurBuf;
        const tmp = this.hmBlurTmp;
        for (let i = 0; i < nCells; i++) {
          const o = i * 4;
          buf[o] = this.hmEmaR[i];
          buf[o + 1] = this.hmEmaG[i];
          buf[o + 2] = this.hmEmaB[i];
          buf[o + 3] = this.hmEmaW[i];
        }

        // 1 crisp separable [0.20, 0.60, 0.20] blur pass across weighted RGBW channels
        for (let z = 0; z < rows; z++) {
          const rowBase = z * cols;
          for (let x = 0; x < cols; x++) {
            const xL = x > 0 ? x - 1 : 0;
            const xR = x + 1 < cols ? x + 1 : cols - 1;
            const oL = (rowBase + xL) * 4;
            const oC = (rowBase + x) * 4;
            const oR = (rowBase + xR) * 4;
            for (let k = 0; k < 4; k++) {
              tmp[oC + k] = buf[oL + k] * 0.20 + buf[oC + k] * 0.60 + buf[oR + k] * 0.20;
            }
          }
        }
        for (let z = 0; z < rows; z++) {
          const zU = z > 0 ? z - 1 : 0;
          const zD = z + 1 < rows ? z + 1 : rows - 1;
          for (let x = 0; x < cols; x++) {
            const oU = (zU * cols + x) * 4;
            const oC = (z * cols + x) * 4;
            const oD = (zD * cols + x) * 4;
            for (let k = 0; k < 4; k++) {
              buf[oC + k] = tmp[oU + k] * 0.20 + tmp[oC + k] * 0.60 + tmp[oD + k] * 0.20;
            }
          }
        }

        for (let i = 0; i < nCells; i++) {
          const o = i * 4;
          const w = buf[o + 3];
          if (w <= 0.05) {
            bytes[o] = 0; bytes[o + 1] = 0; bytes[o + 2] = 0; bytes[o + 3] = 0;
          } else {
            const invW = 1 / w;
            const [cr, cg, cb] = boostSat(buf[o] * invW, buf[o + 1] * invW, buf[o + 2] * invW, 1.05);
            const alpha = clamp(Math.pow(Math.max(0, w - 0.05), 0.46) * 0.27, 0, 0.44);
            bytes[o] = Math.min(255, Math.round(cr * 255));
            bytes[o + 1] = Math.min(255, Math.round(cg * 255));
            bytes[o + 2] = Math.min(255, Math.round(cb * 255));
            bytes[o + 3] = Math.min(255, Math.round(alpha * 255));
          }
        }
      }

      gl.bindTexture(gl.TEXTURE_2D, this.heatmapTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    }

    _getBirthParentColors(sim, f, lens) {
      const child = f.personId !== null && f.personId !== undefined ? sim.getPerson(f.personId) : null;
      const pIds = child && child.parentIds ? child.parentIds : null;
      const mother = pIds && pIds[0] !== undefined ? sim.getPerson(pIds[0]) : null;
      const father = pIds && pIds[1] !== undefined ? sim.getPerson(pIds[1]) : null;
      const src1 = mother || child || f.snap;
      const src2 = father || mother || child || f.snap;
      const c1 = src1 ? getAgentRgb(src1, lens) : [230, 167, 60];
      let mR = c1[0] / 255, mG = c1[1] / 255, mB = c1[2] / 255;
      const c2 = src2 ? getAgentRgb(src2, lens) : [66, 152, 201];
      let fR = c2[0] / 255, fG = c2[1] / 255, fB = c2[2] / 255;
      mR += (1 - mR) * 0.14; mG += (1 - mG) * 0.14; mB += (1 - mB) * 0.14;
      fR += (1 - fR) * 0.14; fG += (1 - fG) * 0.14; fB += (1 - fB) * 0.14;
      return {
        mR, mG, mB,
        fR, fG, fB,
        aR: (mR + fR) * 0.5,
        aG: (mG + fG) * 0.5,
        aB: (mB + fB) * 0.5
      };
    }

    render(opts) {
      const { lens, showHeatmap, showTrails, showBonds, selectedId, nowSec } = opts;
      const gl = this.gl;
      const sim = this.sim;
      const people = opts.hideCitizens ? [] : sim.people;
      const n = people.length;

      if (lens === "wealth") updateWealthRange(sim);

      // Sync birth FX directly to each newborn's live position so landing heart & newborn stay locked at the exact same spot
      const BIRTH_LAND_T = 0.42;
      const birthMap = this._birthMap || (this._birthMap = new Map());
      birthMap.clear();
      for (let i = 0; i < sim.fx.length; i++) {
        const f = sim.fx[i];
        if (f.type !== "birth") continue;
        if (f.personId !== null && f.personId !== undefined) {
          const child = sim.getPerson(f.personId);
          if (child && child.alive) {
            f.x = child.x;
            f.z = child.z;
          }
          birthMap.set(f.personId, Math.min(1, f.age / f.duration));
        }
      }

      gl.clearColor(0.11, 0.16, 0.26, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);

      // ---- Pass 0: Procedural Golden Hour Sky Dome ----
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);
      gl.useProgram(this.skyProg);
      gl.bindVertexArray(this.skyVao);
      gl.uniform3fv(this.skyLoc.camForward, this.camForward);
      gl.uniform3fv(this.skyLoc.camRight, this.camRight);
      gl.uniform3fv(this.skyLoc.camUp, this.camUp);
      gl.uniform1f(this.skyLoc.aspect, this.viewW / Math.max(1, this.viewH));
      gl.uniform1f(this.skyLoc.tanHalfFov, Math.tan(this.fov * 0.5));
      this._skyTension = this._skyTension === undefined
        ? (sim.tensionLevel || 0)
        : this._skyTension + ((sim.tensionLevel || 0) - this._skyTension) * 0.04;
      const targetWaste = sim.activePreset === "mad_max" ? 1.0 : 0.0;
      const targetAi = sim.government === "ai_governance" ? 1.0 : 0.0;
      this._skyWasteland = this._skyWasteland === undefined ? targetWaste : this._skyWasteland + (targetWaste - this._skyWasteland) * 0.05;
      this._skyAiGlow = this._skyAiGlow === undefined ? targetAi : this._skyAiGlow + (targetAi - this._skyAiGlow) * 0.05;
      gl.uniform1f(this.skyLoc.time, nowSec);
      gl.uniform1f(this.skyLoc.tension, this._skyTension);
      gl.uniform1f(this.skyLoc.wasteland, this._skyWasteland);
      gl.uniform1f(this.skyLoc.aiGlow, this._skyAiGlow);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      this._syncTerrainGpu(sim);

      const shockType = sim.shock ? sim.shock.type : null;
      let hr = 0.34, hg = 0.64, hb = 0.58, ha = 0.16;
      let br = 0.50, bg = 0.74, bb = 0.84;
      if (shockType === "boom") {
        hr = 0.84; hg = 0.66; hb = 0.36; ha = 0.22;
        br = 0.88; bg = 0.72; bb = 0.42;
      } else if (shockType === "famine") {
        hr = 0.78; hg = 0.36; hb = 0.32; ha = 0.14;
        br = 0.82; bg = 0.42; bb = 0.38;
      }

      if (showHeatmap) {
        this._updateHeatmapField(sim, lens, nowSec);
        this._uploadHeatmapTexture(sim, lens);
      }

      const spotCount = Math.min(6, sim.hotspots.length);
      for (let i = 0; i < spotCount; i++) {
        const spot = sim.hotspots[i];
        const o = i * 4;
        this.spotUniformArr[o] = spot.x;
        this.spotUniformArr[o + 1] = spot.z;
        this.spotUniformArr[o + 2] = spot.radius;
        this.spotUniformArr[o + 3] = ha * (0.8 + 0.3 * Math.sin(spot.phase));
      }

      // ---- Pass 1: Physical 3D Architectural Base Plate (with Terrain-Wrapped Heatmap, Basins & Borders) ----
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
      gl.disable(gl.BLEND);

      gl.useProgram(this.plateProg);
      gl.bindVertexArray(this.plateVao);
      gl.uniformMatrix4fv(this.plateLoc.vp, false, this.vp);
      gl.uniform2f(this.plateLoc.dims, sim.worldW, sim.worldD);
      gl.uniform3fv(this.plateLoc.camPos, this.camPos);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.heatmapTex);
      gl.uniform1i(this.plateLoc.heatmapTex, 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D,this.landMap);
      gl.uniform1i(this.plateLoc.landMap,2);
      gl.uniform1f(this.plateLoc.time,nowSec);
      gl.uniform1f(this.plateLoc.grid,opts.showGrid ? 1 : 0);
      gl.uniform1f(this.plateLoc.showHeatmap, showHeatmap ? 1.0 : 0.0);
      gl.uniform1i(this.plateLoc.spotCount, spotCount);
      gl.uniform4fv(this.plateLoc.spots, this.spotUniformArr);
      gl.uniform3f(this.plateLoc.basinCol, hr, hg, hb);
      gl.uniform3f(this.plateLoc.borderCol, br, bg, bb);
      gl.uniform1f(this.plateLoc.tension, this._skyTension);
      gl.uniform1f(this.plateLoc.wasteland, this._skyWasteland);
      gl.uniform1f(this.plateLoc.aiGlow, this._skyAiGlow);
      gl.drawElements(gl.TRIANGLES, this.plateIndexCount, gl.UNSIGNED_SHORT, 0);

      this._drawLandscape();

      // ---- Pass 2: Ground Decals (City Hall Plazas, Citizen Shadows, Rings, Halos, FX) ----
      gl.enable(gl.BLEND);
      gl.depthMask(false);

      const mobList = sim.mobs || [];
      this._ensureGroundCap(sim.hotspots.length * 6 + n * 4 + (showBonds ? n * 6 : 0) + 512 + sim.fx.length * 30 + mobList.length * 4);
      let qCount = 0;

      for (let i = 0; i < sim.hotspots.length; i++) {
        const spot = sim.hotspots[i];
        const targetPol = hexToRgb01(sim.coalitions[spot.polBias % sim.coalitions.length].color);
        const targetFaith = hexToRgb01(sim.religions[spot.faithBias % sim.religions.length].color);
        if (!this.hallPolRgb[i]) {
          this.hallPolRgb[i] = [...targetPol];
          this.hallFaithRgb[i] = [...targetFaith];
        } else {
          const pCur = this.hallPolRgb[i];
          const fCur = this.hallFaithRgb[i];
          pCur[0] += (targetPol[0] - pCur[0]) * 0.08;
          pCur[1] += (targetPol[1] - pCur[1]) * 0.08;
          pCur[2] += (targetPol[2] - pCur[2]) * 0.08;
          fCur[0] += (targetFaith[0] - fCur[0]) * 0.08;
          fCur[1] += (targetFaith[1] - fCur[1]) * 0.08;
          fCur[2] += (targetFaith[2] - fCur[2]) * 0.08;
        }
        const pr = this.hallPolRgb[i];
        const fr = this.hallFaithRgb[i];
        // City Hall civic plaza pad, political ring & sacred inner glow
        this._pushGroundQuad(qCount++, spot.x, 0.55, spot.z, 64, 0.04, 0.06, 0.11, 0.42, 1);
        this._pushGroundQuad(qCount++, spot.x, 0.60, spot.z, 68, pr[0], pr[1], pr[2], 0.38, 2);
        this._pushGroundQuad(qCount++, spot.x, 0.62, spot.z, 56, fr[0], fr[1], fr[2], 0.20, 0);
        if ((spot.siegeProgress || 0) > 0.02) {
          const [sr, sg, sb] = hexToRgb01(spot.siegeColor || "#fb7185");
          const spPulse = 0.5 + 0.5 * Math.sin(nowSec * 8 + i);
          this._pushGroundQuad(qCount++, spot.x, 0.72, spot.z, 74 + spPulse * 5, sr, sg, sb, 0.32 + spot.siegeProgress * 0.45, 2);
          this._pushGroundQuad(qCount++, spot.x, 0.74, spot.z, 38 + spot.siegeProgress * 28, sr, sg, sb, 0.28 * spot.siegeProgress, 0);
        }
        if ((spot.captureFlash || 0) > 0.02) {
          this._pushGroundQuad(qCount++, spot.x, 0.78, spot.z, 94 * (1.2 - spot.captureFlash * 0.3), 1.0, 0.92, 0.62, spot.captureFlash * 0.55, 0);
        }
      }

      // Marching mob & warband rally/march rings
      for (let i = 0; i < mobList.length; i++) {
        const m = mobList[i];
        const [mr, mg, mb] = hexToRgb01(m.color || "#fb7185");
        const mPulse = 0.5 + 0.5 * Math.sin(nowSec * (m.fighting ? 12 : 6) + m.id);
        this._pushGroundQuad(qCount++, m.x, 0.70, m.z, m.radius * (0.64 + 0.08 * mPulse), mr, mg, mb, m.fighting ? 0.55 : 0.34, 2);
        this._pushGroundQuad(qCount++, m.x, 0.68, m.z, m.radius * 0.42, mr, mg, mb, m.fighting ? 0.22 : 0.12, 0);
      }

      // Additive local birth flashes illuminating nearby ground right as the heart lands
      for (let i = 0; i < sim.fx.length; i++) {
        const f = sim.fx[i];
        if (f.type !== "birth") continue;
        const t = Math.min(1, f.age / f.duration);
        if (t < BIRTH_LAND_T - 0.02 || t >= BIRTH_LAND_T + 0.34) continue;
        const ft = (t - (BIRTH_LAND_T - 0.02)) / 0.36;
        const rise = Math.min(1, ft / 0.06);
        const outerDecay = rise * Math.exp(-ft * 6.5);
        const coreDecay = rise * Math.exp(-ft * 12.0);
        const outerR = 30 + ft * 135;
        qCount = this._pushGroundQuadGrid(qCount, f.x, 1.05, f.z, outerR, 1.0, 0.88, 0.50, 0.62 * outerDecay, 0, outerR > 55 ? 3 : 1);
        this._pushGroundQuad(qCount++, f.x, 1.12, f.z, 10 + ft * 44, 1.0, 0.98, 0.88, 0.98 * coreDecay, 0);
      }

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      this._drawGroundQuads(0, qCount);

      // Alpha ground decals (shadows, highlighted selection/kin rings, plague pulses, shockwaves)
      const selected = selectedId !== null ? sim.getPerson(selectedId) : null;
      const hiPartnerId = selected && selected.alive && selected.partner && selected.partner.alive ? selected.partner.id : -1;
      const hiChildren = selected && selected.alive && selected.childrenIds.length > 0 ? new Set(selected.childrenIds) : null;

      const alphaStart = qCount;

      for (let i = 0; i < n; i++) {
        const p = people[i];
        const r = p.r || 6.5;
        const bt = birthMap.get(p.id);
        if (bt === undefined || bt >= BIRTH_LAND_T) {
          this._pushGroundQuad(qCount++, p.x, 0.75, p.z, r * 1.45, 0.01, 0.02, 0.05, 0.28, 1);
        }

        if (p.isMonarch) {
          const mPulse = 0.5 + 0.5 * Math.sin(nowSec * 3.5);
          this._pushGroundQuad(qCount++, p.x, 0.96, p.z, r * (2.35 + 0.25 * mPulse), 0.98, 0.78, 0.22, 0.82, 2);
          this._pushGroundQuad(qCount++, p.x, 0.94, p.z, r * 1.45, 0.96, 0.65, 0.14, 0.24, 0);
        }
        if (p._fightTimer > 0) {
          const fPulse = 0.5 + 0.5 * Math.sin(nowSec * 18 + p.id);
          this._pushGroundQuad(qCount++, p.x, 0.94, p.z, r * (1.85 + 0.45 * fPulse), 1.0, 0.42, 0.18, 0.72, 2);
        }
        if (p.infected > 0) {
          const pulse = 0.5 + 0.5 * Math.sin(nowSec * 9 + p.id);
          this._pushGroundQuad(qCount++, p.x, 0.90, p.z, r * (2.0 + 0.35 * pulse), 0.80, 0.36, 0.32, 0.55 + 0.35 * pulse, 2);
        }
        if (selected && p.id === selected.id) {
          this._pushGroundQuad(qCount++, p.x, 1.00, p.z, r * 2.25, 0.98, 0.84, 0.46, 0.95, 2);
        } else if (p.id === hiPartnerId) {
          this._pushGroundQuad(qCount++, p.x, 0.92, p.z, r * 1.9, 0.88, 0.70, 0.36, 0.78, 2);
        } else if (hiChildren && hiChildren.has(p.id)) {
          this._pushGroundQuad(qCount++, p.x, 0.90, p.z, r * 1.8, 0.50, 0.76, 0.86, 0.72, 2);
        }
      }

      // Option 3: Shared Couple Halo (unified stadium aura when together, smooth split into twin rings + dashed floor tether when apart)
      if (showBonds) {
        for (let i = 0; i < n; i++) {
          const p = people[i];
          if (p.partner !== null && p.id < p.partner.id && p.partner.alive) {
            const prt = p.partner;
            const isHi = selected && (p.id === selected.id || prt.id === selected.id);
            const dx = prt.x - p.x;
            const dz = prt.z - p.z;
            const dist = Math.hypot(dx, dz) || 1;
            const ux = dx / dist;
            const uz = dz / dist;

            const c1 = getAgentRgb(p, lens);
            const r1 = c1[0], g1 = c1[1], b1 = c1[2];
            const c2 = getAgentRgb(prt, lens);
            const lift = isHi ? 0.38 : 0.27;
            let cr = (r1 + c2[0]) / 510;
            let cg = (g1 + c2[1]) / 510;
            let cb = (b1 + c2[2]) / 510;
            cr = cr + (1 - cr) * lift;
            cg = cg + (1 - cg) * lift;
            cb = cb + (1 - cb) * lift;

            if (dist < 56) {
              const mergeT = clamp((56 - dist) / 20, 0, 1);
              const haloRad = Math.max(p.r || 6.5, prt.r || 6.5) * (isHi ? 2.3 : 2.05);
              const haloAlpha = (isHi ? 0.95 : 0.68) * mergeT;
              qCount = this._pushOrientedGroundQuad(
                qCount,
                (p.x + prt.x) * 0.5,
                isHi ? 0.94 : 0.84,
                (p.z + prt.z) * 0.5,
                ux, uz,
                dist * 0.5,
                haloRad,
                cr, cg, cb, haloAlpha,
                100.0
              );
            }

            if (dist > 36) {
              const splitT = clamp((dist - 36) / 20, 0, 1);
              const distFade = isHi ? 1.0 : clamp((260 - dist) / 100, 0, 1);
              if (splitT * distFade > 0.02) {
                const sepAlpha = (isHi ? 0.86 : 0.51) * splitT * distFade;
                if (!isHi) {
                  qCount = this._pushOrientedGroundQuad(qCount, p.x, 0.84, p.z, 1, 0, 0, (p.r || 6.5) * 1.55, cr, cg, cb, sepAlpha, 100.0);
                  qCount = this._pushOrientedGroundQuad(qCount, prt.x, 0.84, prt.z, 1, 0, 0, (prt.r || 6.5) * 1.55, cr, cg, cb, sepAlpha, 100.0);
                }
                const dashes = Math.min(5, Math.max(2, Math.round(dist / 24)));
                const dashHalf = Math.min(4.8, (dist / dashes) * 0.24);
                const dashRad = isHi ? 2.6 : 1.85;
                const dashAlpha = sepAlpha * (isHi ? 0.78 : 0.62);
                for (let k = 0; k < dashes; k++) {
                  const u = (k + 0.5) / dashes;
                  qCount = this._pushOrientedGroundQuad(
                    qCount,
                    p.x + dx * u,
                    isHi ? 0.92 : 0.82,
                    p.z + dz * u,
                    ux, uz,
                    dashHalf,
                    dashRad,
                    cr, cg, cb, dashAlpha,
                    10.0
                  );
                }
              }
            }
          }

          if (p.age < 17 && p.primaryParent !== null && p.primaryParent.alive) {
            const par = p.primaryParent;
            const isHi = selected && (p.id === selected.id || par.id === selected.id);
            const dx = par.x - p.x;
            const dz = par.z - p.z;
            const dist = Math.hypot(dx, dz) || 1;
            if (isHi || dist < 130) {
              const alpha = isHi ? 0.88 : 0.46 * clamp((130 - dist) / 55, 0.35, 1);
              const kc1 = getAgentRgb(p, lens);
              const kr1 = kc1[0], kg1 = kc1[1], kb1 = kc1[2];
              const kc2 = getAgentRgb(par, lens);
              const kLift = isHi ? 0.24 : 0.14;
              let kr = (kr1 + kc2[0]) / 510;
              let kg = (kg1 + kc2[1]) / 510;
              let kb = (kb1 + kc2[2]) / 510;
              kr += (1 - kr) * kLift;
              kg += (1 - kg) * kLift;
              kb += (1 - kb) * kLift;
              qCount = this._pushOrientedGroundQuad(
                qCount,
                (p.x + par.x) * 0.5,
                isHi ? 0.91 : 0.85,
                (p.z + par.z) * 0.5,
                dx / dist, dz / dist,
                Math.max(0, dist * 0.5 - 2),
                isHi ? 4.2 : 2.8,
                kr, kg, kb, alpha,
                10.0
              );
              if (!isHi) {
                this._pushGroundQuad(qCount++, p.x, 0.85, p.z, (p.r || 4.8) * 1.6, kr, kg, kb, alpha * 0.65, 2);
              }
            }
          }
        }
      } else if (selected && selected.alive && selected.childrenIds.length > 0) {
        for (let k = 0; k < selected.childrenIds.length; k++) {
          const child = sim.getPerson(selected.childrenIds[k]);
          if (child && child.alive) {
            const dx = child.x - selected.x;
            const dz = child.z - selected.z;
            const dist = Math.hypot(dx, dz) || 1;
            const kc1 = getAgentRgb(selected, lens);
            const kr1 = kc1[0], kg1 = kc1[1], kb1 = kc1[2];
            const kc2 = getAgentRgb(child, lens);
            let kr = (kr1 + kc2[0]) / 510;
            let kg = (kg1 + kc2[1]) / 510;
            let kb = (kb1 + kc2[2]) / 510;
            kr += (1 - kr) * 0.24;
            kg += (1 - kg) * 0.24;
            kb += (1 - kb) * 0.24;
            qCount = this._pushOrientedGroundQuad(
              qCount,
              (selected.x + child.x) * 0.5,
              0.91,
              (selected.z + child.z) * 0.5,
              dx / dist, dz / dist,
              Math.max(0, dist * 0.5 - 2),
              4.2,
              kr, kg, kb, 0.88,
              10.0
            );
          }
        }
      }

      for (let i = 0; i < sim.fx.length; i++) {
        const f = sim.fx[i];
        const t = Math.min(1, f.age / f.duration);
        const [fr, fg, fb] = hexToRgb01(f.color);
        if (f.type === "death") {
          const isHero = selectedId !== null && f.personId === selectedId;
          const emberR = (isHero ? 26 : 15) * (1 - t * 0.55);
          this._pushGroundQuad(qCount++, f.x, 1.15, f.z, emberR, 0.72, 0.88, 1.0, (1 - t) * (isHero ? 0.70 : 0.38), 0);
          const rad = 8 + Math.pow(t, 0.72) * f.maxRadius * (isHero ? 1.45 : 1.0);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.25, f.z, rad * 1.18, 0.72, 0.88, 1.0, (1 - t) * (isHero ? 0.85 : 0.48), 3, rad * 1.18 > 55 ? 3 : 1);
          if (t > 0.14) {
            const t2 = (t - 0.14) / 0.86;
            const rad2 = 6 + Math.pow(t2, 0.75) * f.maxRadius * (isHero ? 1.0 : 0.65);
            qCount = this._pushGroundQuadGrid(qCount, f.x, 1.30, f.z, rad2 * 1.18, 0.86, 0.94, 1.0, (1 - t2) * (isHero ? 0.75 : 0.36), 3, rad2 * 1.18 > 55 ? 3 : 1);
          }
        } else if (f.type === "birth") {
          const pc = this._getBirthParentColors(sim, f, lens);
          if (t < BIRTH_LAND_T) {
            const lt = t / BIRTH_LAND_T;
            this._pushGroundQuad(qCount++, f.x, 1.14, f.z, 16 - lt * 10, pc.aR, pc.aG, pc.aB, 0.36 * Math.sin(lt * Math.PI * 0.5), 0);
            this._pushGroundQuad(qCount++, f.x, 1.20, f.z, 22 - lt * 13, pc.aR, pc.aG, pc.aB, 0.62 * lt, 2);
          } else {
            const postT = (t - BIRTH_LAND_T) / (1 - BIRTH_LAND_T);
            const bloomR = 16 + Math.sin(postT * Math.PI) * 14;
            this._pushGroundQuad(qCount++, f.x, 1.18, f.z, bloomR, pc.aR, pc.aG, pc.aB, Math.sin(postT * Math.PI) * 0.56, 0);
            const rad = 6 + Math.pow(postT, 0.65) * f.maxRadius * 1.18;
            qCount = this._pushGroundQuadGrid(qCount, f.x, 1.26, f.z, rad * 1.18, pc.mR, pc.mG, pc.mB, (1 - postT) * 0.88, 3, rad * 1.18 > 55 ? 3 : 1);
            if (postT > 0.14) {
              const t2 = (postT - 0.14) / 0.86;
              const rad2 = 5 + Math.pow(t2, 0.72) * f.maxRadius * 0.94;
              qCount = this._pushGroundQuadGrid(qCount, f.x, 1.32, f.z, rad2 * 1.18, pc.fR, pc.fG, pc.fB, (1 - t2) * 0.78, 3, rad2 * 1.18 > 55 ? 3 : 1);
            }
          }
        } else if (f.type === "fight") {
          const fRad = 7 + t * (f.maxRadius || 28);
          this._pushGroundQuad(qCount++, f.x, 1.24, f.z, 11 * (1 - t * 0.7), 1.0, 0.84, 0.36, (1 - t) * 0.85, 0);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.26, f.z, fRad, 0.98, 0.42, 0.18, (1 - t) * 0.85, 2, 1);
        } else if (f.type === "capture") {
          const capRad = 18 + Math.pow(t, 0.65) * (f.maxRadius || 135);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.30, f.z, capRad * 1.15, fr, fg, fb, (1 - t) * 0.92, 3, capRad > 55 ? 3 : 1);
          if (t > 0.12) {
            const t2 = (t - 0.12) / 0.88;
            const capRad2 = 12 + Math.pow(t2, 0.7) * (f.maxRadius || 135) * 0.75;
            qCount = this._pushGroundQuadGrid(qCount, f.x, 1.34, f.z, capRad2 * 1.15, 1.0, 0.92, 0.55, (1 - t2) * 0.78, 3, capRad2 > 55 ? 3 : 1);
          }
        } else if (f.type === "election") {
          const elRad = 22 + Math.pow(t, 0.62) * (f.maxRadius || 125);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.28, f.z, elRad, fr, fg, fb, (1 - t) * 0.86, 3, elRad > 55 ? 3 : 1);
          if (t > 0.15) {
            const t2 = (t - 0.15) / 0.85;
            const elRad2 = 16 + Math.pow(t2, 0.65) * (f.maxRadius || 125) * 0.80;
            qCount = this._pushGroundQuadGrid(qCount, f.x, 1.32, f.z, elRad2, 0.98, 0.86, 0.45, (1 - t2) * 0.72, 3, elRad2 > 55 ? 3 : 1);
          }
        } else if (f.type === "coronation") {
          const cRad = 24 + Math.pow(t, 0.58) * (f.maxRadius || 135);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.30, f.z, cRad, 0.98, 0.76, 0.20, (1 - t) * 0.92, 3, cRad > 55 ? 3 : 1);
          if (t > 0.14) {
            const t2 = (t - 0.14) / 0.86;
            const cRad2 = 18 + Math.pow(t2, 0.65) * (f.maxRadius || 135) * 0.78;
            qCount = this._pushGroundQuadGrid(qCount, f.x, 1.34, f.z, cRad2, 0.92, 0.24, 0.32, (1 - t2) * 0.80, 3, cRad2 > 55 ? 3 : 1);
          }
          this._pushGroundQuad(qCount++, f.x, 1.36, f.z, 34 * (1 - t * 0.45), 1.0, 0.88, 0.42, (1 - t) * 0.55, 0);
        } else if (f.type === "decree") {
          const dRad = 20 + Math.pow(t, 0.60) * (f.maxRadius || 130);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.29, f.z, dRad, 0.76, 0.48, 0.98, (1 - t) * 0.88, 3, dRad > 55 ? 3 : 1);
          if (t > 0.16) {
            const t2 = (t - 0.16) / 0.84;
            const dRad2 = 14 + Math.pow(t2, 0.66) * (f.maxRadius || 130) * 0.75;
            qCount = this._pushGroundQuadGrid(qCount, f.x, 1.33, f.z, dRad2, 0.96, 0.80, 0.34, (1 - t2) * 0.76, 3, dRad2 > 55 ? 3 : 1);
          }
        } else if (f.type === "gift") {
          const gRad = 6 + Math.pow(t, 0.65) * (f.maxRadius || 24);
          this._pushGroundQuad(qCount++, f.x, 1.22, f.z, 10 * (1 - t * 0.6), 0.25, 0.90, 0.62, (1 - t) * 0.65, 0);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.24, f.z, gRad, 0.96, 0.84, 0.42, (1 - t) * 0.78, 2, 1);
        } else if (f.type === "tribute") {
          qCount = this._drawTributePulse(sim, f, t, qCount);
        } else if (f.type === "ai_directive") {
          const aiRad = 16 + Math.pow(t, 0.60) * (f.maxRadius || 130);
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.30, f.z, aiRad, 0.14, 0.84, 0.94, (1 - t) * 0.88, 3, aiRad > 55 ? 3 : 1);
          this._pushGroundQuad(qCount++, f.x, 1.32, f.z, 28 * (1 - t * 0.5), 0.42, 0.95, 1.0, (1 - t) * 0.52, 0);
        } else {
          const rad = 6 + t * f.maxRadius;
          qCount = this._pushGroundQuadGrid(qCount, f.x, 1.20, f.z, rad * 1.18, fr, fg, fb, (1 - t) * 0.8, 3, rad * 1.18 > 55 ? 3 : 1);
        }
      }

      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      this._drawGroundQuads(alphaStart, qCount - alphaStart);

      // ---- Pass 2b: Floor-Painted City Name & Flag Plaques in front of City Halls ----
      if (sim.hotspots.length > 0) {
        this._ensureCitySignTextures(sim);
        gl.useProgram(this.signProg);
        gl.bindVertexArray(this.signVao);
        gl.uniformMatrix4fv(this.signLoc.vp, false, this.vp);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
        gl.uniform1i(this.signLoc.heightTex, 0);
        gl.uniform2f(this.signLoc.dims, sim.worldW, sim.worldD);
        gl.uniform2f(this.signLoc.hGrid, sim.terrainCols || 129, sim.terrainRows || 91);
        gl.uniform2f(this.signLoc.hRange, sim.terrainMinY ?? -20, sim.terrainMaxY ?? 65);
        gl.uniform2f(this.signLoc.halfSize, 136, 136);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(-2.0, -4.0);

        for (let i = 0; i < sim.hotspots.length; i++) {
          const spot = sim.hotspots[i];
          const tex = this.citySignTextures[i];
          if (!tex) continue;
          const cdx = this.camPos[0] - spot.x;
          const cdz = this.camPos[2] - spot.z;
          const signAngle = (cdx * cdx + cdz * cdz > 1) ? Math.atan2(cdx, cdz) : this.yaw;
          const ca = Math.cos(signAngle);
          const sa = Math.sin(signAngle);
          gl.uniform2f(this.signLoc.center, spot.x, spot.z);
          gl.uniform2f(this.signLoc.rot, ca, sa);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.uniform1i(this.signLoc.signTex, 1);
          gl.drawElements(gl.TRIANGLES, this.signIndexCount, gl.UNSIGNED_SHORT, 0);
        }

        gl.disable(gl.POLYGON_OFFSET_FILL);
      }

      // ---- Pass 3: Trails & FX Streaks ----
      let lVerts = 0;

      if (showTrails) {
        for (let i = 0; i < n; i++) {
          const p = people[i];
          const tc = p.trailCount;
          if (tc < 1) continue;
          const rgb = getAgentRgb(p, lens);
          const cr = rgb[0] / 255;
          const cg = rgb[1] / 255;
          const cb = rgb[2] / 255;
          const startIdx = tc < 5 ? 0 : p.trailHead;
          let prevX = p.trailX[startIdx];
          let prevZ = p.trailZ[startIdx];
          let prevY = (sim.getTerrainHeight ? sim.getTerrainHeight(prevX, prevZ) : 0) + 1.4;

          for (let k = 1; k < tc; k++) {
            const idx = (startIdx + k) % 5;
            const nx = p.trailX[idx];
            const nz = p.trailZ[idx];
            const ny = (sim.getTerrainHeight ? sim.getTerrainHeight(nx, nz) : 0) + 1.4;
            lVerts = this._pushLine(lVerts, prevX, prevY, prevZ, nx, ny, nz, cr, cg, cb, 0.24 * (k / tc));
            prevX = nx;
            prevY = ny;
            prevZ = nz;
          }
          const pyNow = (sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0) + 1.4;
          lVerts = this._pushLine(lVerts, prevX, prevY, prevZ, p.x, pyNow, p.z, cr, cg, cb, 0.28);
        }
      }

      // Overhead brackets removed — couples & kin now use floor-level Shared Couple Halos & subtle ground tethers in Pass 2

      // Vertical soul-tether light threads (deaths), parabolic sparkle fountain rays (births), & combat sparks / capture banners
      const HALL_SCALE = 46;
      let birthRayCount = 0;
      let fightSparkCount = 0;
      let giftSparkCount = 0;
      for (let i = 0; i < sim.fx.length; i++) {
        const f = sim.fx[i];
        const t = Math.min(1, f.age / f.duration);
        const fty = sim.getTerrainHeight ? sim.getTerrainHeight(f.x, f.z) : 0;
        if (f.type === "tribute" && Number.isFinite(f.snap?.tx) && Number.isFinite(f.snap.tz)) {
          if (t >= 0.08 && t <= 0.88) {
            const [tr, tg, tb] = hexToRgb01(f.color || "#fbbf24");
            const rty = sim.getTerrainHeight ? sim.getTerrainHeight(f.snap.tx, f.snap.tz) : 0;
            const fromMesh = f.snap.fromId >= 0 ? this.hallMeshes[f.snap.fromId % this.hallMeshes.length] : null;
            const toMesh = f.snap.toId >= 0 ? this.hallMeshes[f.snap.toId % this.hallMeshes.length] : null;
            const fyTop = fty + (fromMesh ? fromMesh.topY * HALL_SCALE : 48) + 12;
            const tyTop = rty + (toMesh ? toMesh.topY * HALL_SCALE : 48) + 12;
            const arcPeak = clamp(Math.hypot(f.snap.tx - f.x, f.snap.tz - f.z) * 0.22, 130, 270);
            const prog = clamp((t - 0.08) / 0.78, 0, 1);
            const tailStart = Math.max(0, prog - 0.28);
            const steps = 8;
            const ribbonA = Math.sin(Math.min(1, t / 0.88) * Math.PI) * 0.55;
            for (let si = 0; si < steps; si++) {
              const s0 = lerp(tailStart, prog, si / steps);
              const s1 = lerp(tailStart, prog, (si + 1) / steps);
              const y0 = lerp(fyTop, tyTop, s0) + 4 * arcPeak * s0 * (1 - s0);
              const y1 = lerp(fyTop, tyTop, s1) + 4 * arcPeak * s1 * (1 - s1);
              const fade = ((si + 1) / steps) * ribbonA;
              lVerts = this._pushLine(
                lVerts,
                lerp(f.x, f.snap.tx, s0), y0, lerp(f.z, f.snap.tz, s0),
                lerp(f.x, f.snap.tx, s1), y1, lerp(f.z, f.snap.tz, s1),
                tr, tg, tb, fade
              );
            }
          }
          continue;
        }
        if (f.type === "election" && t < 0.90) {
          const u = t / 0.90;
          const uTail = Math.max(0, u - 0.16);
          const [er, eg, eb] = hexToRgb01(f.color || "#38bdf8");
          const ea = Math.sin(u * Math.PI) * 0.85;
          for (let eIdx = 0; eIdx < 8; eIdx++) {
            const ang = (eIdx / 8) * Math.PI * 2 + 0.2;
            const ex = f.x + Math.cos(ang) * 46;
            const ez = f.z + Math.sin(ang) * 46;
            lVerts = this._pushLine(lVerts, ex, fty + 8 + 72 * uTail, ez, ex, fty + 8 + 72 * u, ez, er, eg, eb, ea);
          }
          continue;
        }
        if (f.type === "coronation" && t < 0.92) {
          const u = t / 0.92;
          const uTail = Math.max(0, u - 0.20);
          const ca = Math.sin(u * Math.PI) * 0.94;
          lVerts = this._pushLine(lVerts, f.x, fty + 18 + 135 * uTail, f.z, f.x, fty + 18 + 135 * u, f.z, 1.0, 0.84, 0.28, ca);
          for (let kIdx = 0; kIdx < 8; kIdx++) {
            const ang = (kIdx / 8) * Math.PI * 2;
            const kx = f.x + Math.cos(ang) * 44;
            const kz = f.z + Math.sin(ang) * 44;
            const warmGold = kIdx % 2 === 0;
            lVerts = this._pushLine(
              lVerts,
              kx, fty + 10 + 92 * uTail, kz,
              kx, fty + 10 + 92 * u, kz,
              warmGold ? 1.0 : 0.94, warmGold ? 0.82 : 0.28, warmGold ? 0.24 : 0.34, ca * 0.9
            );
          }
          continue;
        }
        if (f.type === "decree" && t < 0.90) {
          const u = t / 0.90;
          const uTail = Math.max(0, u - 0.18);
          const da = Math.sin(u * Math.PI) * 0.90;
          for (let dIdx = 0; dIdx < 6; dIdx++) {
            const ang = (dIdx / 6) * Math.PI * 2;
            const dx2 = f.x + Math.cos(ang) * 48;
            const dz2 = f.z + Math.sin(ang) * 48;
            const isGold = dIdx % 2 === 0;
            lVerts = this._pushLine(
              lVerts,
              dx2, fty + 105 * (1 - uTail), dz2,
              dx2, fty + 105 * (1 - u), dz2,
              isGold ? 0.98 : 0.78, isGold ? 0.82 : 0.48, isGold ? 0.32 : 0.98, da
            );
          }
          continue;
        }
        if (f.type === "ai_directive" && t < 0.90) {
          const u = t / 0.90;
          const uTail = Math.max(0, u - 0.20);
          const aa = Math.sin(u * Math.PI) * 0.88;
          for (let aIdx = 0; aIdx < 8; aIdx++) {
            const ang = (aIdx / 8) * Math.PI * 2;
            const ax2 = f.x + Math.cos(ang) * 48;
            const az2 = f.z + Math.sin(ang) * 48;
            lVerts = this._pushLine(lVerts, ax2, fty + 85 * (1 - uTail), az2, ax2, fty + 85 * (1 - u), az2, 0.20, 0.92, 1.0, aa);
          }
          continue;
        }
        if (f.type === "gift" && giftSparkCount < 40 && t < 0.80) {
          giftSparkCount++;
          const u = t / 0.80;
          const uTail = Math.max(0, u - 0.22);
          const ga = (1 - u) * 0.88;
          for (let gIdx = 0; gIdx < 4; gIdx++) {
            const ang = (gIdx / 4) * Math.PI * 2 + (f.personId || 0) * 0.9;
            const gx0 = f.x + Math.cos(ang) * (3 + 11 * uTail);
            const gz0 = f.z + Math.sin(ang) * (3 + 11 * uTail);
            const gx1 = f.x + Math.cos(ang) * (3 + 11 * u);
            const gz1 = f.z + Math.sin(ang) * (3 + 11 * u);
            lVerts = this._pushLine(lVerts, gx0, fty + 10 + 22 * uTail, gz0, gx1, fty + 10 + 22 * u, gz1, 0.34, 0.92, 0.65, ga);
          }
          continue;
        }
        if (f.type === "fight" && fightSparkCount < 45 && t < 0.75) {
          fightSparkCount++;
          const u = t / 0.75;
          const uTail = Math.max(0, u - 0.25);
          const sparkA = (1 - u) * 0.96;
          for (let sIdx = 0; sIdx < 6; sIdx++) {
            const ang = (sIdx / 6) * Math.PI * 2 + (f.personId || 0) * 1.3;
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const r0 = 2 + 17 * uTail;
            const r1 = 2 + 17 * u;
            const y0 = fty + 11 + 18 * uTail - 16 * uTail * uTail;
            const y1 = fty + 11 + 18 * u - 16 * u * u;
            const warm = sIdx % 2 === 0;
            lVerts = this._pushLine(
              lVerts,
              f.x + ca * r0, y0, f.z + sa * r0,
              f.x + ca * r1, y1, f.z + sa * r1,
              1.0, warm ? 0.78 : 0.34, warm ? 0.24 : 0.16, sparkA
            );
          }
          continue;
        }
        if (f.type === "capture" && t < 0.92) {
          const u = t / 0.92;
          const uTail = Math.max(0, u - 0.18);
          const [cr, cg, cb] = hexToRgb01(f.color || "#fbbf24");
          const cA = Math.sin(u * Math.PI) * 0.92;
          for (let bIdx = 0; bIdx < 10; bIdx++) {
            const ang = (bIdx / 10) * Math.PI * 2;
            const bx = f.x + Math.cos(ang) * 44;
            const bz = f.z + Math.sin(ang) * 44;
            lVerts = this._pushLine(
              lVerts,
              bx, fty + 6 + 95 * uTail, bz,
              bx, fty + 6 + 95 * u, bz,
              cr, cg, cb, cA
            );
          }
          continue;
        }
        if (!f.snap) continue;
        if (f.type === "death") {
          if (t < 0.05 || t >= 0.78) continue;
          const st = (t - 0.05) / 0.73;
          const isHero = selectedId !== null && f.personId === selectedId;
          const yOff = Math.pow(st, 0.88) * (isHero ? 108 : 78);
          const sx = f.x + Math.sin(st * 5.2 + (f.personId || 0)) * 1.1;
          const sz = f.z + Math.cos(st * 4.4 + (f.personId || 0)) * 1.1;
          const soulAlpha = Math.sin(Math.min(1, st * 4.5) * Math.PI * 0.5) * Math.pow(1 - st, 1.85);
          lVerts = this._pushLine(
            lVerts,
            f.x, fty + 6, f.z,
            sx, fty + yOff + (f.snap.height || 22) * 0.45, sz,
            0.76, 0.92, 1.0, soulAlpha * (isHero ? 0.58 : 0.36)
          );
        } else if (f.type === "birth" && birthRayCount < 60 && t >= BIRTH_LAND_T && t < 0.96) {
          birthRayCount++;
          const pc = this._getBirthParentColors(sim, f, lens);
          const u = Math.min(1, (t - BIRTH_LAND_T) / (0.96 - BIRTH_LAND_T));
          const uTail = Math.max(0, u - 0.16);
          const rayA = Math.sin(u * Math.PI) * 0.88;
          for (let rIdx = 0; rIdx < 6; rIdx++) {
            const ang = (rIdx / 6) * Math.PI * 2 + (f.personId || 0) * 0.7;
            const ca = Math.cos(ang);
            const sa = Math.sin(ang);
            const r0 = 3 + 21 * uTail;
            const r1 = 3 + 21 * u;
            const y0 = fty + 8 + 44 * uTail - 26 * uTail * uTail;
            const y1 = fty + 8 + 44 * u - 26 * u * u;
            const mod = rIdx % 3;
            const cr = mod === 0 ? pc.mR : mod === 1 ? pc.fR : pc.aR + (1 - pc.aR) * 0.35;
            const cg = mod === 0 ? pc.mG : mod === 1 ? pc.fG : pc.aG + (1 - pc.aG) * 0.35;
            const cb = mod === 0 ? pc.mB : mod === 1 ? pc.fB : pc.aB + (1 - pc.aB) * 0.35;
            lVerts = this._pushLine(
              lVerts,
              f.x + ca * r0, y0, f.z + sa * r0,
              f.x + ca * r1, y1, f.z + sa * r1,
              cr, cg, cb, rayA
            );
          }
        }
      }

      this._drawLines(lVerts);

      // ---- Pass 4: Hardware-Instanced Distinct 3D Male & Female Figurines ----
      if (n > this.maxFigInstancesF) {
        this.maxFigInstancesF = Math.max(n, this.maxFigInstancesF * 2);
        this.figInstDataF = new Float32Array(this.maxFigInstancesF * this.figInstStride);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboF);
        gl.bufferData(gl.ARRAY_BUFFER, this.figInstDataF.byteLength, gl.DYNAMIC_DRAW);
      }
      // The distant batch shares this buffer and can contain the entire population.
      if (n > this.maxFigInstancesM) {
        this.maxFigInstancesM = Math.max(n, this.maxFigInstancesM * 2);
        this.figInstDataM = new Float32Array(this.maxFigInstancesM * this.figInstStride);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboM);
        gl.bufferData(gl.ARRAY_BUFFER, this.figInstDataM.byteLength, gl.DYNAMIC_DRAW);
      }

      const instF = this.figInstDataF;
      const instM = this.figInstDataM;
      // Reuse the existing instance buffers for successive distance groups.
      if (!this.figMidF || this.figMidF.length < n * this.figInstStride) {
        const capacity = this.maxFigInstancesM * this.figInstStride;
        this.figMidF = new Float32Array(capacity);
        this.figMidM = new Float32Array(capacity);
        this.figFar = new Float32Array(capacity);
      }
      let midF = 0, midM = 0, far = 0;
      const camera = this.vp;
      const marginX = 1 + 2 * this.focalPx / this.viewW;
      const marginY = 1 + 2 * this.focalPx / this.viewH;
      let idxF = 0;
      let idxM = 0;
      const motionDt = sim.elapsedSeconds - (this._lastMotionTime ?? 0);
      this._lastMotionTime = sim.elapsedSeconds;

      // Social animation targets: speakers gesture & face listeners; listeners face speakers & nod
      const talkMap = this._talkMap || (this._talkMap = new Map());
      const hearMap = this._hearMap || (this._hearMap = new Map());
      talkMap.clear();
      hearMap.clear();
      if (this._visibleChatIds && this._visibleChatIds.size > 0) {
        const regTalk = (b) => {
          if (!b || !this._visibleChatIds.has(b.personId)) return;
          const speaking = Boolean(this.speakingChatKey && `${b.personId}:${b.text}` === this.speakingChatKey);
          const strength = speaking ? 1.0 : 0.55;
          const prev = talkMap.get(b.personId);
          if (!prev || strength > prev.strength) {
            talkMap.set(b.personId, { listenerId: b.listenerId || null, strength });
          }
          if (b.listenerId) hearMap.set(b.listenerId, b.personId);
        };
        const evChats = sim.chatBalloons || [];
        for (let ci = 0; ci < evChats.length; ci++) regTalk(evChats[ci]);
        const ambChats = this._ambientChats || [];
        for (let ci = 0; ci < ambChats.length; ci++) regTalk(ambChats[ci]);
      }

      const hasTalk = talkMap.size > 0;
      const hasHear = hearMap.size > 0;

      for (let i = 0; i < n; i++) {
        const p = people[i];
        const bt = birthMap.get(p.id);
        if (bt !== undefined && bt < BIRTH_LAND_T) continue;
        let popScale = 1.0;
        if (bt !== undefined && bt < BIRTH_LAND_T + 0.22) {
          const u = (bt - BIRTH_LAND_T) / 0.22;
          popScale = clamp(1 - Math.exp(-u * 6.5) * Math.cos(u * Math.PI * 1.5), 0.18, 1.14);
        }

        // Physical displacement-locked walking cycle calibrated to citizen height (freezes mid-stride when paused)
        const baseH = p.height || 22;
        const prevX = p._wx !== undefined ? p._wx : p.x;
        const prevZ = p._wz !== undefined ? p._wz : p.z;
        const stepDist = Math.hypot(p.x - prevX, p.z - prevZ);
        p._wx = p.x;
        p._wz = p.z;
        const isFighting = p._fightTimer > 0 && sim.inFightRange(p);
        if (motionDt > 0) {
          // Measure actual motion, including collision corrections and family movement.
          const height = baseH * (p.sex === "F" ? 0.97 : 1.06);
          const speed = stepDist / (motionDt * height);
          const target = speed < 0.003 ? 0 : clamp(Math.sqrt(speed), 0.25, 1.25);
          const amplitude = Math.max(target, (p._walkAmp || 0) * Math.exp(-18 * motionDt));
          p._walkAmp = amplitude < 0.01 ? 0 : amplitude;
          // One half cycle spans the forward-to-back reach of the planted foot.
          if (target > 0) {
            const stride = 0.82 * height * Math.sin(0.42 * amplitude);
            p._walkPhase = ((p._walkPhase ?? p.id * 1.73) + Math.PI * stepDist / stride) % (2 * Math.PI);
          }
        }

        // Keep walking phase current off screen. Cull before packing GPU data.
        const ground = sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0;
        const cy = ground + baseH * 0.5;
        const depth = camera[3]*p.x + camera[7]*cy + camera[11]*p.z + camera[15];
        const radius = baseH * 1.6; // allow for shadows and the birth animation
        if (depth < -radius) continue;
        const cx = camera[0]*p.x + camera[4]*cy + camera[8]*p.z + camera[12];
        const clipY = camera[1]*p.x + camera[5]*cy + camera[9]*p.z + camera[13];
        if (Math.abs(cx) > depth + radius*marginX || Math.abs(clipY) > depth + radius*marginY) continue;
        const pixels = baseH * this.focalPx / Math.max(1, depth);
        const rgb = getAgentRgb(p, lens);
        const isSel = selected && selected.id === p.id;
        const fightPhase = p._fightPhase || 0;
        const pulse = isFighting
          ? (0.28 + 0.32 * Math.max(0, Math.sin(fightPhase)))
          : (p.infected > 0 ? 0.5 + 0.5 * Math.sin(nowSec * 9 + p.id) : 0);
        const isFemale = p.sex === "F";
        let buf, slot;
        if (!isSel && pixels < 12) {
          buf = this.figFar;
          slot = far++;
        } else if (!isSel && pixels < 32) {
          buf = isFemale ? this.figMidF : this.figMidM;
          slot = isFemale ? midF++ : midM++;
        } else {
          buf = isFemale ? instF : instM;
          slot = isFemale ? idxF++ : idxM++;
        }
        const o = slot * this.figInstStride;

        buf[o] = p.x;
        buf[o + 1] = p.z;
        buf[o + 2] = (p.r || 6.5) * popScale;
        buf[o + 3] = baseH * (isFemale ? 0.97 : 1.06) * popScale;
        buf[o + 4] = rgb[0] / 255;
        buf[o + 5] = rgb[1] / 255;
        buf[o + 6] = rgb[2] / 255;
        buf[o + 7] = p.health;
        buf[o + 8] = ground;
        buf[o + 9] = isSel ? 1.0 : 0.0;
        buf[o + 10] = p.facing || 0;
        buf[o + 11] = pulse;
        buf[o + 12] = isFighting ? fightPhase : p._walkPhase;
        buf[o + 13] = isFighting ? -clamp(p._fightTimer / 0.35, 0.18, 1.0) : p._walkAmp;

        // Per-person look (body variety, age morphology, appearance seed)
        const lookSeed = (p._lookSeed !== undefined && p._lookSeed >= 0) ? p._lookSeed : (p._lookSeed = lookSeedFor(p.id));
        const lookAge = p.age || 0;
        buf[o + 14] = lookSeed;
        buf[o + 15] = clamp((lookAge - 58) / 24, 0, 1);
        buf[o + 16] = clamp((15 - lookAge) / 13, 0, 1);
        buf[o + 17] = isFemale ? 2 : 1;

        // Social pose: head-turn toward conversation partner / companion, gestures, hand-holding, embraces
        let headTarget = 0;
        let talkAmt = 0;
        let attentive = 0;
        let armMode = 0;
        if (!isFighting) {
          let focus = null;
          if (hasTalk) {
            const tk = talkMap.get(p.id);
            if (tk) {
              talkAmt = tk.strength;
              focus = tk.listenerId ? sim.getPerson(tk.listenerId) : null;
            }
          }
          if (!focus && talkAmt === 0 && hasHear) {
            const sid = hearMap.get(p.id);
            if (sid) {
              attentive = 1;
              focus = sim.getPerson(sid);
            }
          }
          let mate = null;
          let embrace = false;
          if (p._birthHuddle && p._birthHuddle.father && p._birthHuddle.father.alive) {
            mate = p._birthHuddle.father;
            embrace = true;
          } else if (p._birthHuddlePartner && p._birthHuddlePartner.alive) {
            mate = p._birthHuddlePartner;
            embrace = true;
          } else if (p.partner && p.partner.alive && lookAge >= 16 && !(p._fleeTimer > 0)) {
            mate = p.partner;
          }
          if (mate) {
            const mdx = mate.x - p.x;
            const mdz = mate.z - p.z;
            const md2 = mdx * mdx + mdz * mdz;
            if (md2 < 676) {
              if (embrace) {
                armMode = 2;
              } else if (md2 < 400) {
                const fa = p.facing || 0;
                const localX = mdx * Math.cos(fa) - mdz * Math.sin(fa);
                armMode = localX >= 0 ? 1 : -1;
              }
              if (!focus) focus = mate;
            }
          }
          if (focus && focus.alive) {
            const fdx = focus.x - p.x;
            const fdz = focus.z - p.z;
            if (fdx * fdx + fdz * fdz < 110 * 110) {
              let dYaw = Math.atan2(fdx, fdz) - (p.facing || 0);
              while (dYaw > Math.PI) dYaw -= Math.PI * 2;
              while (dYaw < -Math.PI) dYaw += Math.PI * 2;
              headTarget = clamp(dYaw, -1.05, 1.05);
            }
          }
        }
        p._headYaw = lerp(p._headYaw || 0, headTarget, 0.16);
        buf[o + 18] = p._headYaw;
        buf[o + 19] = talkAmt;
        buf[o + 20] = armMode;
        buf[o + 21] = p.fights?.injury > 0 && p._walkAmp > 0.1 ? -p.fights.injury : attentive;
      }

      const FINIAL_SCALE = 6.8;
      const hallInst = this.hallInstData;

      if (idxF + idxM + midF + midM + far > 0 || sim.hotspots.length > 0) {
        if (idxF > 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboF);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, instF.subarray(0, idxF * this.figInstStride));
        }
        if (idxM > 0) {
          gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboM);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, instM.subarray(0, idxM * this.figInstStride));
        }

        // ---- Pass 4a: Stencil-Guarded Planar Projected Silhouette Shadows ----
        gl.depthMask(false);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.enable(gl.STENCIL_TEST);
        gl.stencilFunc(gl.EQUAL, 0, 0xFF);
        gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
        gl.useProgram(this.shadowProg);
        gl.uniformMatrix4fv(this.shadowLoc.vp, false, this.vp);
        gl.uniform2f(this.shadowLoc.dims, sim.worldW, sim.worldD);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.heightTex);
        gl.uniform1i(this.shadowLoc.heightTex, 0);
        gl.uniform2f(this.shadowLoc.hGrid, sim.terrainCols || 129, sim.terrainRows || 91);
        gl.uniform2f(this.shadowLoc.hRange, sim.terrainMinY ?? -20, sim.terrainMaxY ?? 65);

        if (idxF > 0) {
          gl.bindVertexArray(this.figFemaleShadowVao);
          gl.drawElementsInstanced(gl.TRIANGLES, this.figFemaleShadowIndexCount, gl.UNSIGNED_SHORT, 0, idxF);
        }
        if (idxM > 0) {
          gl.bindVertexArray(this.figMaleShadowVao);
          gl.drawElementsInstanced(gl.TRIANGLES, this.figMaleShadowIndexCount, gl.UNSIGNED_SHORT, 0, idxM);
        }

        gl.bindBuffer(gl.ARRAY_BUFFER, this.hallInstVbo);
        for (let i = 0; i < sim.hotspots.length; i++) {
          const spot = sim.hotspots[i];
          const mesh = this.hallMeshes[i % this.hallMeshes.length];
          const fMesh = this.finialMeshes[spot.faithBias % this.finialMeshes.length];
          const facing = this._getHallFacing(i);
          const hy = sim.getTerrainHeight ? sim.getTerrainHeight(spot.x, spot.z) : 0;

          hallInst[0] = spot.x;
          hallInst[1] = spot.z;
          hallInst[2] = HALL_SCALE;
          hallInst[3] = HALL_SCALE;
          hallInst[8] = hy - 1.5;
          hallInst[10] = facing;
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, hallInst);
          gl.bindVertexArray(mesh.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, 1);

          hallInst[0] = spot.x + mesh.finialZ * Math.sin(facing) * HALL_SCALE;
          hallInst[1] = spot.z + mesh.finialZ * Math.cos(facing) * HALL_SCALE;
          hallInst[2] = FINIAL_SCALE;
          hallInst[3] = FINIAL_SCALE;
          hallInst[8] = hy - 1.5 + mesh.topY * HALL_SCALE;
          hallInst[10] = nowSec * 0.45 + i;
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, hallInst);
          gl.bindVertexArray(fMesh.vao);
          gl.drawElementsInstanced(gl.TRIANGLES, fMesh.indexCount, gl.UNSIGNED_SHORT, 0, 1);
        }
        gl.disable(gl.STENCIL_TEST);

        // ---- Pass 4b: Solid 3D Figurines & City Halls ----
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        if (idxF + idxM + midF + midM + far > 0) {
          gl.useProgram(this.figProg);
          gl.uniformMatrix4fv(this.figLoc.vp, false, this.vp);
          gl.uniform3fv(this.figLoc.camPos, this.camPos);
          gl.uniform1f(this.figLoc.time, nowSec);

          // Only close figures need a separate projected shadow pass.
          if (idxF) {
            gl.bindVertexArray(this.figFemaleVao);
            gl.drawElementsInstanced(gl.TRIANGLES, this.figFemaleIndexCount, gl.UNSIGNED_SHORT, 0, idxF);
          }
          if (idxM) {
            gl.bindVertexArray(this.figMaleVao);
            gl.drawElementsInstanced(gl.TRIANGLES, this.figMaleIndexCount, gl.UNSIGNED_SHORT, 0, idxM);
          }
          const drawGroup = (count, data, buffer, vao, indices) => {
            if (!count) return;
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * this.figInstStride);
            gl.bindVertexArray(vao);
            gl.drawElementsInstanced(gl.TRIANGLES, indices, gl.UNSIGNED_SHORT, 0, count);
          };
          drawGroup(midF, this.figMidF, this.figInstVboF, this.figFemaleShadowVao, this.figFemaleShadowIndexCount);
          drawGroup(midM, this.figMidM, this.figInstVboM, this.figMaleShadowVao, this.figMaleShadowIndexCount);
          drawGroup(far, this.figFar, this.figInstVboM, this.distantVao, this.distantIndexCount);
        }

        if (sim.hotspots.length > 0) {
          gl.useProgram(this.hallProg);
          gl.uniformMatrix4fv(this.hallLoc.vp, false, this.vp);
          gl.uniform3fv(this.hallLoc.camPos, this.camPos);
          gl.uniform1f(this.hallLoc.time, nowSec);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.hallInstVbo);

          const nSpots = sim.hotspots.length;
          const sendPulses = new Float32Array(nSpots);
          const recvPulses = new Float32Array(nSpots);
          const tribColors = new Array(nSpots);
          for (let fi = 0; fi < sim.fx.length; fi++) {
            const f = sim.fx[fi];
            if (f.type !== "tribute") continue;
            const ft = Math.min(1, f.age / Math.max(0.01, f.duration));
            const sIdx = f.snap?.fromId >= 0 ? f.snap.fromId : -1;
            const rIdx = f.snap?.toId >= 0 ? f.snap.toId : -1;
            const rgb = hexToRgb01(f.color || "#fbbf24");
            if (sIdx >= 0 && sIdx < nSpots && ft < 0.72) {
              const sp = Math.sin((ft / 0.72) * Math.PI);
              if (sp > sendPulses[sIdx]) {
                sendPulses[sIdx] = sp;
                tribColors[sIdx] = rgb;
              }
            }
            if (rIdx >= 0 && rIdx < nSpots && ft >= 0.54) {
              const rp = Math.sin(((ft - 0.54) / 0.46) * Math.PI);
              if (rp > recvPulses[rIdx]) {
                recvPulses[rIdx] = rp;
                tribColors[rIdx] = rgb;
              }
            }
          }

          for (let i = 0; i < sim.hotspots.length; i++) {
            const spot = sim.hotspots[i];
            const mesh = this.hallMeshes[i % this.hallMeshes.length];
            const fMesh = this.finialMeshes[spot.faithBias % this.finialMeshes.length];
            const facing = this._getHallFacing(i);
            const polCol = this.hallPolRgb[i] || [0.7, 0.7, 0.75];
            const faithCol = this.hallFaithRgb[i] || [0.9, 0.8, 0.4];
            const hy = sim.getTerrainHeight ? sim.getTerrainHeight(spot.x, spot.z) : 0;
            const sendP = sendPulses[i];
            const recvP = recvPulses[i];
            const tc = tribColors[i] || [1.0, 0.78, 0.24];

            if (spot.flag) {
              const {c1,c2,c3}=spot.flag;
              gl.uniform3fv(this.hallLoc.flagColors[0],hexToRgb01(c1));
              gl.uniform3fv(this.hallLoc.flagColors[1],hexToRgb01(c2));
              gl.uniform3fv(this.hallLoc.flagColors[2],hexToRgb01(c3));
            }
            gl.uniform3f(this.hallLoc.polCol, polCol[0], polCol[1], polCol[2]);
            gl.uniform3f(this.hallLoc.faithCol, faithCol[0], faithCol[1], faithCol[2]);
            gl.uniform2f(this.hallLoc.tributePulse, sendP, recvP);
            gl.uniform3f(this.hallLoc.tributeCol, tc[0], tc[1], tc[2]);

            hallInst[0] = spot.x;
            hallInst[1] = spot.z;
            hallInst[2] = HALL_SCALE;
            hallInst[3] = HALL_SCALE;
            hallInst[8] = hy - 1.5;
            hallInst[10] = facing;
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, hallInst);
            gl.bindVertexArray(mesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, 1);

            const finialBob = sendP * 2.2 * Math.sin(nowSec * 9.0) + recvP * 3.8 * Math.sin(nowSec * 7.0);
            const finialSpinBoost = sendP * 2.6 + recvP * 4.2;
            hallInst[0] = spot.x + mesh.finialZ * Math.sin(facing) * HALL_SCALE;
            hallInst[1] = spot.z + mesh.finialZ * Math.cos(facing) * HALL_SCALE;
            hallInst[2] = FINIAL_SCALE;
            hallInst[3] = FINIAL_SCALE;
            hallInst[8] = hy - 1.5 + mesh.topY * HALL_SCALE + finialBob;
            hallInst[10] = nowSec * 0.45 + i + finialSpinBoost;
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, hallInst);
            gl.bindVertexArray(fMesh.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, fMesh.indexCount, gl.UNSIGNED_SHORT, 0, 1);
          }
        }

        gl.bindVertexArray(null);
        gl.enable(gl.BLEND);
      }

      // ---- Pass 4b: Deceased Ghosts/Souls, Birth Hearts & 3D Tribute Caravans ----
      let gIdxF = 0;
      let gIdxM = 0;
      let gIdxH = 0;
      let oIdx = 0;
      let oGlowIdx = 0;
      let rIdx = 0;
      const instH = this.heartInstData;
      const instOrb = this.tributeOrbInstData;
      const instOrbGlow = this.tributeGlowInstData;
      const instRing = this.tributeRingInstData;
      const pushTribInst = (buf, idx, maxN, x, y, z, rad, h, r, g, b, sel, alphaNeg, yaw) => {
        if (idx >= maxN) return idx;
        const o = idx * this.figInstStride;
        buf[o] = x; buf[o + 1] = z; buf[o + 2] = rad; buf[o + 3] = h;
        buf[o + 4] = r; buf[o + 5] = g; buf[o + 6] = b; buf[o + 7] = 1.0;
        buf[o + 8] = y; buf[o + 9] = sel; buf[o + 10] = yaw; buf[o + 11] = alphaNeg;
        buf[o + 12] = 0; buf[o + 13] = 0; buf[o + 14] = 0; buf[o + 15] = 0;
        return idx + 1;
      };
      for (let i = 0; i < sim.fx.length; i++) {
        const f = sim.fx[i];
        const t = Math.min(1, f.age / f.duration);
        if (f.type === "tribute" && Number.isFinite(f.snap?.tx) && Number.isFinite(f.snap.tz)) {
          const [tr, tg, tb] = hexToRgb01(f.color || "#fbbf24");
          const fromY = sim.getTerrainHeight ? sim.getTerrainHeight(f.x, f.z) : 0;
          const toY = sim.getTerrainHeight ? sim.getTerrainHeight(f.snap.tx, f.snap.tz) : 0;
          const fromMesh = f.snap.fromId >= 0 ? this.hallMeshes[f.snap.fromId % this.hallMeshes.length] : null;
          const toMesh = f.snap.toId >= 0 ? this.hallMeshes[f.snap.toId % this.hallMeshes.length] : null;
          const fromTopY = fromY + (fromMesh ? fromMesh.topY * HALL_SCALE : 48) + 12;
          const toTopY = toY + (toMesh ? toMesh.topY * HALL_SCALE : 48) + 12;

          // Act 1: Sending temple extraction vortex (rising contracting 3D halo rings + spiraling gems)
          if (t < 0.56) {
            for (let ri = 0; ri < 2; ri++) {
              const rp = clamp((t - ri * 0.14) / 0.42, 0, 1);
              if (rp > 0 && rp < 1) {
                const rad = 52 - 30 * rp;
                const ry = lerp(fromY + 10, fromTopY - 2, rp);
                const ra = Math.sin(rp * Math.PI) * 0.72;
                rIdx = pushTribInst(instRing, rIdx, this.maxTributeRingInst, f.x, ry, f.z, rad, Math.max(22, rad * 0.65), tr, tg, tb, 3.0, -ra, nowSec * 1.6);
              }
            }
            for (let gi = 0; gi < 6; gi++) {
              const gp = clamp((t - gi * 0.045) / 0.34, 0, 1);
              if (gp > 0 && gp < 1) {
                const ang = (gi / 6) * Math.PI * 2 + gp * 3.8 + nowSec * 1.2;
                const orbitR = (1 - gp * 0.75) * 44;
                const gx = f.x + Math.cos(ang) * orbitR;
                const gz = f.z + Math.sin(ang) * orbitR;
                const gy = lerp(fromY + 12, fromTopY, gp * gp);
                const sc = Math.sin(gp * Math.PI);
                oIdx = pushTribInst(instOrb, oIdx, this.maxTributeOrbInst, gx, gy, gz, 5.2 * (0.65 + 0.35 * sc), 9.2 * (0.65 + 0.35 * sc), tr, tg, tb, 4.0, -1.0, nowSec * 3.0 + gi);
              }
            }
          }

          // Act 2: Graceful high 3D parabolic sky caravan of gems & luminous aura motes
          for (let ci = 0; ci < 6; ci++) {
            const cp = (t - 0.08 - ci * 0.045) / 0.54;
            if (cp < 0 || cp > 1) continue;
            const arcPeak = clamp(Math.hypot(f.snap.tx - f.x, f.snap.tz - f.z) * 0.22, 130, 270);
            const cx = lerp(f.x, f.snap.tx, cp);
            const cz = lerp(f.z, f.snap.tz, cp);
            const cy = lerp(fromTopY, toTopY, cp) + 4 * arcPeak * cp * (1 - cp) + Math.sin(cp * Math.PI * 4 + ci) * 4;
            const leader = ci === 0 ? 1.32 : (1.0 - ci * 0.09);
            const gR = 7.4 * leader, gH = 12.8 * leader;
            oIdx = pushTribInst(instOrb, oIdx, this.maxTributeOrbInst, cx, cy, cz, gR, gH, tr, tg, tb, 4.0, -1.0, nowSec * 3.4 + ci * 0.9);
            const auraA = Math.sin(cp * Math.PI) * (ci === 0 ? 0.58 : 0.36);
            oGlowIdx = pushTribInst(instOrbGlow, oGlowIdx, this.maxTributeOrbInst, cx, cy - 2.5, cz, gR * 1.65, gH * 1.45, tr, tg, tb, 3.0, -auraA, nowSec * 1.8);
          }

          // Act 3: Receiving temple coronation bloom (expanding halo rings + celebratory gem fountain)
          if (t >= 0.58) {
            for (let ri = 0; ri < 2; ri++) {
              const rp = clamp((t - 0.58 - ri * 0.12) / 0.30, 0, 1);
              if (rp > 0 && rp < 1) {
                const rad = 16 + 68 * Math.pow(rp, 0.72);
                const ry = lerp(toTopY + 4, toY + 26, rp);
                const ra = Math.sin(rp * Math.PI) * 0.80;
                rIdx = pushTribInst(instRing, rIdx, this.maxTributeRingInst, f.snap.tx, ry, f.snap.tz, rad, Math.max(24, rad * 0.58), tr, tg, tb, 3.0, -ra, -nowSec * 1.4);
              }
            }
            for (let gi = 0; gi < 8; gi++) {
              const gp = clamp((t - 0.60 - (gi % 2) * 0.05) / 0.35, 0, 1);
              if (gp > 0 && gp < 1) {
                const ang = (gi / 8) * Math.PI * 2 + gp * 1.6;
                const rad = 12 + 46 * Math.pow(gp, 0.75);
                const gy = toTopY + Math.sin(gp * Math.PI) * 32 - gp * gp * 38;
                const sc = Math.sin(gp * Math.PI);
                oIdx = pushTribInst(instOrb, oIdx, this.maxTributeOrbInst, f.snap.tx + Math.cos(ang) * rad, gy, f.snap.tz + Math.sin(ang) * rad, 5.8 * sc, 10.2 * sc, tr, tg, tb, 4.0, -1.0, nowSec * 3.8 + gi);
                oGlowIdx = pushTribInst(instOrbGlow, oGlowIdx, this.maxTributeOrbInst, f.snap.tx + Math.cos(ang) * rad, gy - 2, f.snap.tz + Math.sin(ang) * rad, 8.8 * sc, 14.0 * sc, tr, tg, tb, 3.0, -(sc * 0.44), nowSec * 2.0);
              }
            }
          }
          continue;
        }
        if (!f.snap || (f.type !== "death" && f.type !== "birth")) continue;
        const snap = f.snap;
        const isHero = selectedId !== null && f.personId === selectedId;
        const isFemale = snap.sex === "F";
        const buf = isFemale ? instF : instM;
        const maxInst = isFemale ? this.maxFigInstancesF : this.maxFigInstancesM;
        const baseH = (snap.height || 22) * (isFemale ? 0.97 : 1.06);
        const baseR = snap.r || 6.5;
        const fty = sim.getTerrainHeight ? sim.getTerrainHeight(f.x, f.z) : 0;

        if (f.type === "death") {
          const rgb = getAgentRgb(snap, lens);
          // 1) Fading semi-transparent body on the base plate
          if (t < 0.65) {
            const bodyAlpha = 0.58 * Math.pow(1 - t / 0.65, 1.4);
            const curIdx = isFemale ? gIdxF : gIdxM;
            if (bodyAlpha > 0.01 && curIdx < maxInst) {
              const o = (isFemale ? gIdxF++ : gIdxM++) * this.figInstStride;
              buf[o] = f.x;
              buf[o + 1] = f.z;
              buf[o + 2] = baseR;
              buf[o + 3] = baseH;
              buf[o + 4] = rgb[0] / 255;
              buf[o + 5] = rgb[1] / 255;
              buf[o + 6] = rgb[2] / 255;
              buf[o + 7] = snap.health || 0.2;
              buf[o + 8] = fty;
              buf[o + 9] = 0.0;
              buf[o + 10] = snap.facing || 0;
              buf[o + 11] = -bodyAlpha;
              buf[o + 12] = 0;
              buf[o + 13] = 0;
              this._writeGhostLook(buf, o, f.personId, snap, isFemale);
            }
          }

          // 2) Elevating luminous 3D soul spinning gracefully around itself (disappears sooner at t = 0.78)
          if (t >= 0.05 && t < 0.78) {
            const st = (t - 0.05) / 0.73;
            const soulAlpha = Math.sin(Math.min(1, st * 4.5) * Math.PI * 0.5) * Math.pow(1 - st, 1.85) * (isHero ? 0.88 : 0.72);
            const curIdx = isFemale ? gIdxF : gIdxM;
            if (soulAlpha > 0.01 && curIdx < maxInst) {
              const yOff = Math.pow(st, 0.88) * (isHero ? 108 : 78);
              const sx = f.x + Math.sin(st * 5.2 + (f.personId || 0)) * 1.1;
              const sz = f.z + Math.cos(st * 4.4 + (f.personId || 0)) * 1.1;
              const o = (isFemale ? gIdxF++ : gIdxM++) * this.figInstStride;
              buf[o] = sx;
              buf[o + 1] = sz;
              buf[o + 2] = baseR * (0.96 - st * 0.14);
              buf[o + 3] = baseH * (1 + st * 0.12);
              buf[o + 4] = rgb[0] / 255;
              buf[o + 5] = rgb[1] / 255;
              buf[o + 6] = rgb[2] / 255;
              buf[o + 7] = 1.0;
              buf[o + 8] = fty + yOff;
              buf[o + 9] = 2.0;
              const spinDir = ((f.personId || 0) & 1) ? 1 : -1;
              buf[o + 10] = (snap.facing || 0) + spinDir * Math.pow(st, 1.12) * Math.PI * 6.0;
              buf[o + 11] = -soulAlpha;
              buf[o + 12] = 0;
              buf[o + 13] = 0;
              this._writeGhostLook(buf, o, f.personId, snap, isFemale);
            }
          }
        } else if (f.type === "birth") {
          const pc = this._getBirthParentColors(sim, f, lens);
          // Straight vertical solid 3D heart falling directly onto the newborn's live spot
          if (t < BIRTH_LAND_T && gIdxH < this.maxHeartInstances) {
            const lt = t / BIRTH_LAND_T;
            const drop = Math.pow(1 - lt, 1.75) * 66;
            const scale = 0.65 + 0.45 * Math.sin(lt * Math.PI * 0.5);
            const o = gIdxH++ * this.figInstStride;
            instH[o] = f.x;
            instH[o + 1] = f.z;
            instH[o + 2] = baseR * 1.45 * scale;
            instH[o + 3] = baseR * 2.4 * scale;
            instH[o + 4] = pc.aR;
            instH[o + 5] = pc.aG;
            instH[o + 6] = pc.aB;
            instH[o + 7] = 1.0;
            instH[o + 8] = fty + drop;
            instH[o + 9] = 4.0;
            instH[o + 10] = (snap.facing || 0) + lt * Math.PI * 3.0;
            instH[o + 11] = -1.0;
            instH[o + 12] = 0;
            instH[o + 13] = 0;
          }
        }
      }

      if (gIdxH > 0 || oIdx > 0 || oGlowIdx > 0 || rIdx > 0 || gIdxF > 0 || gIdxM > 0) {
        gl.useProgram(this.figProg);
        gl.uniformMatrix4fv(this.figLoc.vp, false, this.vp);
        gl.uniform3fv(this.figLoc.camPos, this.camPos);
        gl.uniform1f(this.figLoc.time, nowSec);

        if (gIdxH > 0) {
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          gl.bindVertexArray(this.heartVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.heartInstVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, instH.subarray(0, gIdxH * this.figInstStride));
          gl.drawElementsInstanced(gl.TRIANGLES, this.heartIndexCount, gl.UNSIGNED_SHORT, 0, gIdxH);
        }

        if (oIdx > 0) {
          gl.disable(gl.BLEND);
          gl.depthMask(true);
          gl.bindVertexArray(this.tributeOrbVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.tributeOrbInstVbo);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, instOrb.subarray(0, oIdx * this.figInstStride));
          gl.drawElementsInstanced(gl.TRIANGLES, this.tributeOrbIndexCount, gl.UNSIGNED_SHORT, 0, oIdx);
        }

        if (gIdxF > 0 || gIdxM > 0 || oGlowIdx > 0 || rIdx > 0) {
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.depthMask(false);

          if (gIdxF > 0) {
            gl.bindVertexArray(this.figFemaleVao);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboF);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, instF.subarray(0, gIdxF * this.figInstStride));
            gl.drawElementsInstanced(gl.TRIANGLES, this.figFemaleIndexCount, gl.UNSIGNED_SHORT, 0, gIdxF);
          }

          if (gIdxM > 0) {
            gl.bindVertexArray(this.figMaleVao);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.figInstVboM);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, instM.subarray(0, gIdxM * this.figInstStride));
            gl.drawElementsInstanced(gl.TRIANGLES, this.figMaleIndexCount, gl.UNSIGNED_SHORT, 0, gIdxM);
          }

          if (oGlowIdx > 0) {
            gl.bindVertexArray(this.tributeGlowVao);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.tributeGlowInstVbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, instOrbGlow.subarray(0, oGlowIdx * this.figInstStride));
            gl.drawElementsInstanced(gl.TRIANGLES, this.tributeOrbIndexCount, gl.UNSIGNED_SHORT, 0, oGlowIdx);
          }

          if (rIdx > 0) {
            gl.bindVertexArray(this.tributeRingVao);
            gl.bindBuffer(gl.ARRAY_BUFFER, this.tributeRingInstVbo);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, instRing.subarray(0, rIdx * this.figInstStride));
            gl.drawElementsInstanced(gl.TRIANGLES, this.tributeRingIndexCount, gl.UNSIGNED_SHORT, 0, rIdx);
          }
        }

        gl.bindVertexArray(null);
        gl.enable(gl.BLEND);
        gl.depthMask(true);
      }

      // ---- Pass 5: Crisp 2D Overlay (Health Badges, Birth Flashes & Hero Death Marker) ----
      if (this.labelCtx) {
        const lctx = this.labelCtx;
        lctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        lctx.clearRect(0, 0, this.viewW, this.viewH);

        // Zoom-proportional subtle medical micro-badge (hidden in distant views except for selected citizen)
        let badgeCount = 0;
        if (selected && selected.alive && selected.health < 0.28) {
          const pt = this._healthAnchor(selected);
          if (pt.visible && pt.x >= -24 && pt.x <= this.viewW + 24 && pt.y >= -24 && pt.y <= this.viewH + 24) {
            const pxR = 6.5 * this.focalPx / Math.max(20, pt.depth);
            const sc = clamp(pxR / 9.5, 0.48, 1.0);
            const pulse = 0.5 + 0.5 * Math.sin(nowSec * (selected.health < 0.18 ? 9.5 : 5.5) + selected.id);
            this._drawHealthPackage(lctx, pt.x, pt.y, sc, pulse, selected.health, 0.92);
            badgeCount++;
          }
        }
        for (let i = 0; i < n && badgeCount < 24; i++) {
          const p = people[i];
          if (!p.alive || p.health >= 0.25 || (selected && p.id === selected.id)) continue;
          const pt = this._healthAnchor(p);
          if (!pt.visible || pt.x < -24 || pt.x > this.viewW + 24 || pt.y < -24 || pt.y > this.viewH + 24) continue;
          const pxR = 6.5 * this.focalPx / Math.max(20, pt.depth);
          if (pxR < 3.6) continue;
          const fade = clamp((pxR - 3.6) / 3.8, 0, 1) * 0.82;
          const sc = clamp(pxR / 11.5, 0.36, 0.90);
          const pulse = 0.5 + 0.5 * Math.sin(nowSec * (p.health < 0.18 ? 9.5 : 5.5) + p.id);
          this._drawHealthPackage(lctx, pt.x, pt.y, sc, pulse, p.health, fade);
          badgeCount++;
        }

        // Crisp local starburst flash glint right at heart touchdown (capped at 48)
        let birthFlashCount = 0;
        for (let i = 0; i < sim.fx.length && birthFlashCount < 48; i++) {
          const f = sim.fx[i];
          if (f.type !== "birth") continue;
          const t = Math.min(1, f.age / f.duration);
          if (t < BIRTH_LAND_T - 0.02 || t >= BIRTH_LAND_T + 0.28) continue;
          const fy = (sim.getTerrainHeight ? sim.getTerrainHeight(f.x, f.z) : 0) + 10;
          const pt = this.worldToScreen(f.x, fy, f.z);
          if (!pt.visible || pt.x < -60 || pt.x > this.viewW + 60 || pt.y < -60 || pt.y > this.viewH + 60) continue;
          const sc = clamp(this.worldRadiusToScreen(f.x, fy, f.z, 6.5) / 8.5, 0.28, 1.35);
          const ft = (t - (BIRTH_LAND_T - 0.02)) / 0.30;
          const pop = Math.min(1, ft / 0.08) * Math.pow(1 - ft, 1.85);
          if (pop <= 0.02) continue;
          birthFlashCount++;

          const r = (22 + ft * 28) * sc;
          lctx.save();
          lctx.globalCompositeOperation = "lighter";
          const grad = lctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, r);
          grad.addColorStop(0, `rgba(255, 252, 232, ${(pop * 0.96).toFixed(3)})`);
          grad.addColorStop(0.38, `rgba(255, 214, 102, ${(pop * 0.50).toFixed(3)})`);
          grad.addColorStop(1, "rgba(255, 196, 68, 0)");
          lctx.fillStyle = grad;
          lctx.beginPath();
          lctx.arc(pt.x, pt.y, r, 0, Math.PI * 2);
          lctx.fill();

          if (ft < 0.72) {
            const len = (24 + ft * 16) * sc;
            const core = 2.6 * sc;
            lctx.fillStyle = `rgba(255, 253, 240, ${(pop * 0.92).toFixed(3)})`;
            lctx.beginPath();
            lctx.moveTo(pt.x, pt.y - len);
            lctx.lineTo(pt.x + core, pt.y - core);
            lctx.lineTo(pt.x + len, pt.y);
            lctx.lineTo(pt.x + core, pt.y + core);
            lctx.lineTo(pt.x, pt.y + len);
            lctx.lineTo(pt.x - core, pt.y + core);
            lctx.lineTo(pt.x - len, pt.y);
            lctx.lineTo(pt.x - core, pt.y - core);
            lctx.closePath();
            lctx.fill();
          }
          lctx.restore();
        }

        // Twinkling 4-point celebration stars rising gently above newborn after heart touchdown (capped at 36)
        let starFxCount = 0;
        for (let i = 0; i < sim.fx.length && starFxCount < 36; i++) {
          const f = sim.fx[i];
          if (f.type !== "birth") continue;
          const t = Math.min(1, f.age / f.duration);
          if (t < BIRTH_LAND_T || t >= 0.98) continue;
          const fty = sim.getTerrainHeight ? sim.getTerrainHeight(f.x, f.z) : 0;
          const pxR = this.worldRadiusToScreen(f.x, fty + 8, f.z, 6.5);
          if (pxR < 2.2) continue;
          const sc = clamp(pxR / 9.0, 0.45, 1.15);
          const u = (t - BIRTH_LAND_T) / (0.98 - BIRTH_LAND_T);
          const fade = Math.sin(u * Math.PI);
          const pc = this._getBirthParentColors(sim, f, lens);
          const mStar = `rgb(${Math.round(pc.mR * 255)}, ${Math.round(pc.mG * 255)}, ${Math.round(pc.mB * 255)})`;
          const fStar = `rgb(${Math.round(pc.fR * 255)}, ${Math.round(pc.fG * 255)}, ${Math.round(pc.fB * 255)})`;
          starFxCount++;
          lctx.save();
          for (let s = 0; s < 3; s++) {
            const ang = (s / 3) * Math.PI * 2 + nowSec * 1.4 + (f.personId || 0);
            const sx = f.x + Math.cos(ang) * (4 + u * 10);
            const sz = f.z + Math.sin(ang) * (4 + u * 10);
            const sy = fty + 14 + u * 28 + s * 6 + Math.sin(nowSec * 7 + s * 2.1) * 2.2;
            const pt = this.worldToScreen(sx, sy, sz);
            if (!pt.visible) continue;
            const sr = (2.8 + 1.4 * Math.sin(nowSec * 9 + s)) * sc;
            lctx.globalAlpha = fade * (0.72 + 0.28 * Math.sin(nowSec * 8 + s));
            lctx.fillStyle = s % 2 === 0 ? mStar : fStar;
            lctx.beginPath();
            lctx.moveTo(pt.x, pt.y - sr * 1.5);
            lctx.lineTo(pt.x + sr * 0.38, pt.y - sr * 0.38);
            lctx.lineTo(pt.x + sr * 1.5, pt.y);
            lctx.lineTo(pt.x + sr * 0.38, pt.y + sr * 0.38);
            lctx.lineTo(pt.x, pt.y + sr * 1.5);
            lctx.lineTo(pt.x - sr * 0.38, pt.y + sr * 0.38);
            lctx.lineTo(pt.x - sr * 1.5, pt.y);
            lctx.lineTo(pt.x - sr * 0.38, pt.y - sr * 0.38);
            lctx.closePath();
            lctx.fill();
          }
          lctx.restore();
        }

        if (selectedId !== null) {
          for (let i = 0; i < sim.fx.length; i++) {
            const f = sim.fx[i];
            if (f.type !== "death" || f.personId !== selectedId) continue;
            const t = Math.min(1, f.age / f.duration);
            if (t >= 0.78) continue;
            const st = t >= 0.05 ? (t - 0.05) / 0.73 : 0;
            const yOff = st > 0 ? Math.pow(st, 0.88) * 108 : 0;
            const sx = f.x + (st > 0 ? Math.sin(st * 5.2 + (f.personId || 0)) * 1.1 : 0);
            const sz = f.z + (st > 0 ? Math.cos(st * 4.4 + (f.personId || 0)) * 1.1 : 0);
            const fty = sim.getTerrainHeight ? sim.getTerrainHeight(sx, sz) : 0;
            const pt = this.worldToScreen(sx, fty + 22 + yOff * 0.75, sz);
            if (!pt.visible) continue;
            const fade = Math.max(0, 1 - st);
            lctx.save();
            lctx.globalAlpha = fade;
            lctx.strokeStyle = "#e2f1ff";
            lctx.lineWidth = 1.5;
            lctx.setLineDash([4, 3]);
            lctx.beginPath();
            lctx.arc(pt.x, pt.y, 11 + t * 24, 0, Math.PI * 2);
            lctx.stroke();
            lctx.setLineDash([]);
            lctx.font = "700 14px system-ui, sans-serif";
            lctx.fillStyle = "#e2f1ff";
            lctx.textBaseline = "middle";
            lctx.fillText("†", pt.x, pt.y - 1);
            lctx.restore();
          }
        }

        // Camera-proximity conversation speech balloons (one speaker at a time)
        this._drawConversationBalloons(lctx, sim, selectedId, nowSec);
      }
    }

    _isOccludedByHall(px, py, pz, sim) {
      const spots = sim && sim.hotspots;
      if (!spots || !spots.length) return false;
      const cx = this.camPos[0];
      const cy = this.camPos[1];
      const cz = this.camPos[2];
      const dx = px - cx;
      const dy = py - cy;
      const dz = pz - cz;
      const a = dx * dx + dz * dz;
      if (a < 1e-4) return false;

      const testCyl = (hx, hz, radius, yMin, yMax) => {
        const ocx = cx - hx;
        const ocz = cz - hz;
        const b = 2 * (ocx * dx + ocz * dz);
        const c = ocx * ocx + ocz * ocz - radius * radius;
        const disc = b * b - 4 * a * c;
        if (disc < 0) return false;
        const sq = Math.sqrt(disc);
        let t1 = (-b - sq) / (2 * a);
        let t2 = (-b + sq) / (2 * a);
        if (t2 < 0.02 || t1 > 0.98) return false;
        if (t1 < 0.02) t1 = 0.02;
        if (t2 > 0.98) t2 = 0.98;
        const y1 = cy + dy * t1;
        const y2 = cy + dy * t2;
        const loY = Math.min(y1, y2);
        const hiY = Math.max(y1, y2);
        return hiY >= yMin && loY <= yMax;
      };

      for (let i = 0; i < spots.length; i++) {
        const s = spots[i];
        const hy = (sim.getTerrainHeight ? sim.getTerrainHeight(s.x, s.z) : 0) - 1.5;
        if (
          testCyl(s.x, s.z, 56, hy, hy + 52) ||
          testCyl(s.x, s.z, 40, hy + 40, hy + 106) ||
          testCyl(s.x, s.z, 18, hy + 96, hy + 128)
        ) {
          return true;
        }
      }
      return false;
    }

    _drawConversationBalloons(lctx, sim, selectedId, nowSec) {
      if (this.distance > 960 || !sim || !sim.people) {
        this._visibleChatIds.clear();
        this.visibleChatBalloons = [];
        return;
      }
      const people = sim.people;
      const n = people.length;

      // Prune expired ambient banter (keep active voice-over alive while speaking)
      for (let i = this._ambientChats.length - 1; i >= 0; i--) {
        const ac = this._ambientChats[i];
        const owner = sim.getPerson(ac.personId);
        const isSpeakingAc = Boolean(this.speakingChatKey && `${ac.personId}:${ac.text}` === this.speakingChatKey);
        if (isSpeakingAc && owner && owner.alive) {
          ac.expiresAt = Math.max(ac.expiresAt, nowSec + 0.6);
          continue;
        }
        if (!owner || !owner.alive || nowSec >= ac.expiresAt) {
          this._ambientChats.splice(i, 1);
        }
      }

      const activeIds = new Set();
      const eventChats = sim.chatBalloons || [];
      for (let i = 0; i < eventChats.length; i++) {
        activeIds.add(eventChats[i].personId);
      }
      for (let i = 0; i < this._ambientChats.length; i++) {
        activeIds.add(this._ambientChats[i].personId);
      }

      // Gently spawn diverse ambient conversations & paired replies whenever zoomed near citizens
      if (this._ambientChats.length < 3 && nowSec >= this._ambientChatNextSec) {
        this._ambientChatNextSec = nowSec + 3.2 + Math.random() * 1.6;
        const closePool = [];
        for (let i = 0; i < n; i++) {
          const p = people[i];
          if (!p || !p.alive || p.id === selectedId || activeIds.has(p.id) || (p._chatCooldownUntil || 0) > nowSec) continue;
          const gy = sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0;
          const camD = Math.hypot(p.x - this.camPos[0], gy - this.camPos[1], p.z - this.camPos[2]);
          if (camD > 600) continue;
          const topY = gy + (p.height || 22) * (p.sex === "M" ? 1.06 : 0.97) + 4;
          const pxR = this.worldRadiusToScreen(p.x, topY, p.z, 6.5);
          if (pxR < 4.8) continue;
          if (this._isOccludedByHall(p.x, topY, p.z, sim)) continue;
          closePool.push({ p, camD });
        }
        closePool.sort((a, b) => a.camD - b.camD);

        let spawned = 0;
        for (let c = 0; c < closePool.length && spawned < 1 && this._ambientChats.length < 3; c++) {
          const { p } = closePool[c];
          if (activeIds.has(p.id)) continue;
          let msg = null;
          let listener = null;

          // 1) Bonded couple or parent-child interactions (balanced so neighbors/elders also speak often)
          if (p.partner && p.partner.alive && Math.hypot(p.x - p.partner.x, p.z - p.partner.z) < 48 && Math.random() < 0.38) {
            listener = p.partner;
            msg = this._buildAmbientLine(p, listener, "couple", sim);
          } else if (p.age >= 18 && p.childrenIds && p.childrenIds.length > 0 && Math.random() < 0.52) {
            for (let k = 0; k < p.childrenIds.length; k++) {
              const ch = sim.getPerson(p.childrenIds[k]);
              if (ch && ch.alive && ch.age < 16 && Math.hypot(p.x - ch.x, p.z - ch.z) < 42) {
                listener = ch;
                msg = this._buildAmbientLine(p, listener, "child", sim);
                break;
              }
            }
          }

          // 2) Nearby socializing neighbors or courting singles
          if (!msg) {
            for (let j = 0; j < closePool.length; j++) {
              const other = closePool[j].p;
              if (other.id === p.id || activeIds.has(other.id)) continue;
              const d = Math.hypot(p.x - other.x, p.z - other.z);
              if (d < 52) {
                const relKind = (p.partner === null && other.partner === null && p.sex !== other.sex && p.age >= 18 && other.age >= 18)
                  ? "courting"
                  : "neighbor";
                listener = other;
                msg = this._buildAmbientLine(p, listener, relKind, sim);
                break;
              }
            }
          }

          // 3) Solo elder, struggling/affluent, or active-shock commentary near camera
          if (!msg && (p.age >= 68 || p.wealth < 15 || p.wealth > 180 || (sim.shock && sim.shock.remaining > 0))) {
            msg = this._buildAmbientLine(p, null, "neighbor", sim);
          }

          if (msg) {
            const openerObj = {
              kind: "ambient",
              category: msg.category,
              personId: p.id,
              listenerId: listener ? listener.id : null,
              hasReply: false,
              text: msg.text,
              accent: msg.accent,
              icon: msg.icon,
              priority: 1,
              createdAt: nowSec,
              expiresAt: nowSec + 7.6,
              duration: 7.6
            };
            this._ambientChats.push(openerObj);
            if (sim.recordAmbientChat) sim.recordAmbientChat(msg.category,p.id);
            if (this.ambientChatCounts && msg.category) {
              this.ambientChatCounts[msg.category] = (this.ambientChatCounts[msg.category] || 0) + 1;
              this.ambientChatTotal = (this.ambientChatTotal || 0) + 1;
            }
            activeIds.add(p.id);
            p._chatCooldownUntil = nowSec + 20;
            spawned++;

            // Natural 2-person back-and-forth reply 2.0s later from listener
            if (
              listener &&
              listener.alive &&
              listener.age >= 6 &&
              listener.id !== selectedId &&
              !activeIds.has(listener.id) &&
              (listener._chatCooldownUntil || 0) <= nowSec &&
              this._ambientChats.length < 4 &&
              Math.random() < 0.85
            ) {
              const replyObj = msg.reply
                ? { text: msg.reply, accent: msg.accent, icon: msg.icon }
                : this._buildAmbientReply(msg.category, p, listener, sim);
              openerObj.hasReply = true;
              this._ambientChats.push({
                kind: "ambient",
                category: msg.category,
                personId: listener.id,
                listenerId: p.id,
                replyToId: p.id,
                text: replyObj.text,
                accent: replyObj.accent || msg.accent,
                icon: replyObj.icon || msg.icon,
                priority: 2,
                createdAt: nowSec + 1.25,
                expiresAt: nowSec + 8.45,
                duration: 7.2
              });
              activeIds.add(listener.id);
              listener._chatCooldownUntil = nowSec + 20;
            }
          }
        }
      }

      // Score and filter all live event + close ambient balloons (wall-clock reading lifetime + stickiness)
      const candidates = [];
      const pushCandidate = (b, lifeT) => {
        if (lifeT >= 1.0) return;
        const p = sim.getPerson(b.personId);
        if (!p || !p.alive || p.id === selectedId) return;
        const gy = sim.getTerrainHeight ? sim.getTerrainHeight(p.x, p.z) : 0;
        const camD = Math.hypot(p.x - this.camPos[0], gy - this.camPos[1], p.z - this.camPos[2]);
        if (camD > 760) return;
        const topY = gy + (p.height || 22) * (p.sex === "M" ? 1.06 : 0.97) + 4.5;
        const pt = this.worldToScreen(p.x, topY, p.z);
        if (!pt.visible || pt.x < 72 || pt.x > this.viewW - 72 || pt.y < 52 || pt.y > this.viewH - 96) return;
        const pxR = this.worldRadiusToScreen(p.x, topY, p.z, 6.5);
        if (pxR < 4.2) return;
        if (this._isOccludedByHall(p.x, topY, p.z, sim)) return;

        const utterKey = `${b.personId}:${b.text}`;
        const isSpeaking = Boolean(this.speakingChatKey && utterKey === this.speakingChatKey);
        const fadeIn = Math.min(1, lifeT / 0.08);
        const fadeOut = lifeT > 0.84 ? Math.max(0, 1 - (lifeT - 0.84) / 0.16) : 1;
        const distFade = clamp(1 - (camD - 540) / 220, 0, 1);
        const rawAlpha = fadeIn * fadeOut * distFade;
        const alpha = isSpeaking ? Math.max(rawAlpha, 0.98) : rawAlpha;
        if (alpha <= 0.04) return;

        const isAlreadyShown = this._visibleChatIds.has(b.personId);
        const stickyBonus = isAlreadyShown ? 160 : 0;
        const recentPenalty = (!isAlreadyShown && this._recentlyShownTexts && this._recentlyShownTexts.includes(b.text)) ? -240 : 0;
        const catKey = String(b.category || b.kind || "");
        const dramaFocus = Boolean(sim.isDramaChatFocusActive && sim.isDramaChatFocusActive());
        const isDramaBalloon = /^(drama_|shock_|moral_)/.test(catKey) ||
          /^(battle|capture|liberation|flee|clash|election|coronation|decree|outbreak)$/.test(catKey) ||
          (catKey === "gift" && sim.activePreset === "altruism");
        const dramaBonus = dramaFocus && isDramaBalloon ? 480 : 0;
        candidates.push({
          utterKey,
          isSpeaking,
          personId: b.personId,
          listenerId: b.listenerId || null,
          replyToId: b.replyToId || null,
          hasReply: Boolean(b.hasReply),
          isAmbient: b.kind === "ambient",
          isDramaBalloon,
          kind: b.kind,
          cat: catKey,
          text: b.text,
          accent: b.accent,
          icon: b.icon,
          camD,
          sex: p.sex,
          age: p.age,
          priority: b.priority || 1,
          ptX: pt.x,
          ptY: pt.y,
          lifeT,
          alpha,
          score: (b.priority || 1) * 220 + (isSpeaking ? 1400 : 0) + dramaBonus + stickyBonus + recentPenalty - camD * 0.45
        });
      };

      for (let i = 0; i < eventChats.length; i++) {
        const b = eventChats[i];
        if (b._seenSec === undefined) b._seenSec = nowSec;
        const wallElapsed = nowSec - b._seenSec;
        const isSpeakingEv = Boolean(this.speakingChatKey && `${b.personId}:${b.text}` === this.speakingChatKey);
        if (!isSpeakingEv && wallElapsed >= 8.0) continue;
        const life = clamp(wallElapsed / 8.0, 0, 1);
        pushCandidate(b, isSpeakingEv ? Math.min(0.65, life) : life);
      }
      for (let i = 0; i < this._ambientChats.length; i++) {
        const b = this._ambientChats[i];
        if (nowSec < b.createdAt) continue;
        const isSpeakingAmb = Boolean(this.speakingChatKey && `${b.personId}:${b.text}` === this.speakingChatKey);
        const life = clamp((nowSec - b.createdAt) / Math.max(0.1, b.duration), 0, 1);
        pushCandidate(b, isSpeakingAmb ? Math.min(0.65, life) : life);
      }
      if (candidates.length === 0) {
        this._visibleChatIds.clear();
        this.visibleChatBalloons = [];
        return;
      }

      candidates.sort((a, b) => b.score - a.score);
      const hasActiveSpeaker = Boolean(this.speakingChatKey && candidates.some((c) => c.isSpeaking));

      const MAX_BALLOONS = 1;
      const placed = [];
      const visiblePlaced = [];
      const nextVisibleIds = new Set();
      const placedCands = new Set();
      const placedTexts = new Set();
      const drawnLinks = new Set();
      lctx.save();
      lctx.font = "600 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";

      const boxOverlaps = (bx, by, boxW, boxH) => {
        for (let k = 0; k < placed.length; k++) {
          const r = placed[k];
          if (bx < r.x + r.w + 10 && bx + boxW + 10 > r.x && by < r.y + r.h + 10 && by + boxH + 10 > r.y) {
            return true;
          }
        }
        return false;
      };

      const tryPlace = (c) => {
        if (placed.length >= MAX_BALLOONS || placedCands.has(c) || placedTexts.has(c.text)) return false;
        const isSpeaking = Boolean(c.isSpeaking);
        lctx.font = isSpeaking
          ? "700 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
          : "600 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
        const lines = this._wrapBalloonLines(lctx, c.text, 185);
        let maxTw = 0;
        for (let i = 0; i < lines.length; i++) {
          const w = lctx.measureText(lines[i]).width;
          if (w > maxTw) maxTw = w;
        }
        const lineH = 17;
        const eqPad = isSpeaking ? 20 : 0;
        const boxW = Math.ceil(maxTw + 38 + eqPad);
        const boxH = lines.length > 1 ? Math.ceil(lines.length * lineH + 14) : 30;
        const driftY = (1 - Math.pow(1 - c.lifeT, 2)) * 6;
        const bx = clamp(Math.round(c.ptX - boxW * 0.5), 10, Math.max(10, this.viewW - boxW - 10));
        let by = Math.max(10, Math.round(c.ptY - 34 - driftY - boxH));

        if (boxOverlaps(bx, by, boxW, boxH)) {
          const byAlt = Math.max(10, by - boxH - 8);
          if (byAlt === by || boxOverlaps(bx, byAlt, boxW, boxH)) {
            return false;
          }
          by = byAlt;
        }

        const drawAlpha = hasActiveSpeaker && !isSpeaking ? c.alpha * 0.78 : c.alpha;

        if (c.listenerId) {
          const listener = sim.getPerson(c.listenerId);
          if (listener && listener.alive && listener.id !== selectedId) {
            const pairKey = `${Math.min(c.personId, c.listenerId)}:${Math.max(c.personId, c.listenerId)}`;
            if (!drawnLinks.has(pairKey)) {
              const lgy = sim.getTerrainHeight ? sim.getTerrainHeight(listener.x, listener.z) : 0;
              const lTopY = lgy + (listener.height || 22) * (listener.sex === "M" ? 1.06 : 0.97) + 4.5;
              const lPt = this.worldToScreen(listener.x, lTopY, listener.z);
              if (lPt.visible && !this._isOccludedByHall(listener.x, lTopY, listener.z, sim)) {
                this._drawConversationLink(lctx, c.ptX, c.ptY + 4, lPt.x, lPt.y + 4, c.accent, drawAlpha);
                drawnLinks.add(pairKey);
              }
            }
          }
        }

        const popScale = 0.88 + 0.12 * Math.min(1, c.lifeT / 0.10);
        this._drawSpeechBalloon(lctx, c.ptX, c.ptY, bx, by, boxW, boxH, lines, c.accent, c.icon, drawAlpha, popScale, isSpeaking, nowSec);
        placed.push({ x: bx, y: by, w: boxW, h: boxH });
        visiblePlaced.push({
          key: c.utterKey,
          personId: c.personId,
          replyToId: c.replyToId,
          hasReply: c.hasReply,
          cat: c.cat || "",
          kind: c.kind || "",
          text: c.text,
          sex: c.sex,
          age: c.age,
          camD: c.camD,
          lifeT: c.lifeT,
          isAmbient: c.isAmbient,
          priority: c.priority,
          score: c.score
        });
        nextVisibleIds.add(c.personId);
        placedCands.add(c);
        placedTexts.add(c.text);
        if (!this._visibleChatIds.has(c.personId)) {
          const rec = this._recentlyShownTexts || (this._recentlyShownTexts = []);
          rec.push(c.text);
          if (rec.length > 24) rec.shift();
        }
        return true;
      };

      // Prefer the current voice, then the highest-ranked readable conversation.
      if (hasActiveSpeaker) candidates.some(c=>c.isSpeaking && tryPlace(c));
      if (!placed.length) candidates.some(tryPlace);
      this._visibleChatIds = nextVisibleIds;
      this.visibleChatBalloons = visiblePlaced;
      lctx.restore();
    }

    _drawConversationLink(lctx, ax, ay, bx, by, accent, alpha) {
      const dx = bx - ax;
      const dy = by - ay;
      const dist = Math.hypot(dx, dy);
      if (dist < 14 || dist > 340) return;

      const midX = (ax + bx) * 0.5;
      const midY = (ay + by) * 0.5 - Math.min(24, dist * 0.16);
      const col = accent || "#93c5d8";

      lctx.save();
      lctx.globalAlpha = alpha * 0.44;
      lctx.lineCap = "round";
      lctx.strokeStyle = col;
      lctx.lineWidth = 1.25;
      lctx.setLineDash([3, 4]);
      lctx.beginPath();
      lctx.moveTo(ax, ay);
      lctx.quadraticCurveTo(midX, midY, bx, by);
      lctx.stroke();

      lctx.setLineDash([]);
      lctx.fillStyle = col;
      lctx.beginPath();
      lctx.arc(bx, by, 2.0, 0, Math.PI * 2);
      lctx.fill();
      lctx.restore();
    }

    _wrapBalloonLines(lctx, text, maxLinePx = 145) {
      const clean = String(text || "").trim();
      if (!clean) return [""];
      const fullW = lctx.measureText(clean).width;
      if (fullW <= maxLinePx) return [clean];
      const words = clean.split(/\s+/);
      if (words.length < 2) return [clean];

      let bestL1 = clean;
      let bestL2 = "";
      let bestMax = Infinity;
      let bestDiff = Infinity;
      for (let k = 1; k < words.length; k++) {
        const l1 = words.slice(0, k).join(" ");
        const l2 = words.slice(k).join(" ");
        const w1 = lctx.measureText(l1).width;
        const w2 = lctx.measureText(l2).width;
        const mx = Math.max(w1, w2);
        const df = Math.abs(w1 - w2);
        if (mx < bestMax - 0.5 || (Math.abs(mx - bestMax) <= 0.5 && df < bestDiff)) {
          bestMax = mx;
          bestDiff = df;
          bestL1 = l1;
          bestL2 = l2;
        }
      }
      return bestL2 ? [bestL1, bestL2] : [bestL1];
    }

    _drawSpeechBalloon(lctx, headX, headY, bx, by, bw, bh, textOrLines, accent, icon, alpha, scale, isSpeaking = false, nowSec = 0) {
      const lines = Array.isArray(textOrLines) ? textOrLines : [String(textOrLines || "")];
      const cx = bx + bw * 0.5;
      const cy = by + bh * 0.5;
      const lineCol = accent || "#93c5d8";
      const tx = clamp(headX, bx + 12, bx + bw - 12);
      const ty = by + bh;

      lctx.save();
      lctx.globalAlpha = alpha;

      // Callout connector line linking speaker head anchor directly to balloon pill
      lctx.lineCap = "round";
      lctx.strokeStyle = "rgba(4, 8, 20, 0.68)";
      lctx.lineWidth = isSpeaking ? 3.4 : 2.8;
      lctx.beginPath();
      lctx.moveTo(tx, ty);
      lctx.lineTo(headX, headY);
      lctx.stroke();

      lctx.strokeStyle = lineCol;
      lctx.lineWidth = isSpeaking ? 2.1 : 1.35;
      lctx.beginPath();
      lctx.moveTo(tx, ty);
      lctx.lineTo(headX, headY);
      lctx.stroke();

      // Speaker head anchor halo & center dot
      const haloR = isSpeaking ? 6.2 + Math.sin(nowSec * 8) * 1.6 : 4.6;
      lctx.fillStyle = lineCol;
      lctx.globalAlpha = alpha * (isSpeaking ? 0.45 : 0.35);
      lctx.beginPath();
      lctx.arc(headX, headY, haloR, 0, Math.PI * 2);
      lctx.fill();

      lctx.globalAlpha = alpha;
      lctx.fillStyle = "rgba(9, 14, 28, 0.92)";
      lctx.beginPath();
      lctx.arc(headX, headY, isSpeaking ? 4.0 : 3.2, 0, Math.PI * 2);
      lctx.fill();

      lctx.fillStyle = lineCol;
      lctx.beginPath();
      lctx.arc(headX, headY, isSpeaking ? 3.0 : 2.2, 0, Math.PI * 2);
      lctx.fill();

      // Attachment dot on balloon bottom edge
      lctx.beginPath();
      lctx.arc(tx, ty, isSpeaking ? 2.6 : 2.0, 0, Math.PI * 2);
      lctx.fill();

      // Pop-scaled frosted obsidian-glass pill body
      const effScale = isSpeaking ? scale * 1.06 : scale;
      lctx.translate(cx, cy);
      lctx.scale(effScale, effScale);
      lctx.translate(-cx, -cy);

      const r = Math.min(13, bh * 0.46);
      if (isSpeaking) {
        lctx.save();
        lctx.globalAlpha = alpha * 0.28;
        lctx.strokeStyle = lineCol;
        lctx.lineWidth = 5.5;
        lctx.beginPath();
        if (lctx.roundRect) lctx.roundRect(bx, by, bw, bh, r);
        else lctx.rect(bx, by, bw, bh);
        lctx.stroke();
        lctx.restore();

        lctx.shadowColor = lineCol;
        lctx.shadowBlur = 22;
        lctx.shadowOffsetY = 0;
        lctx.fillStyle = "rgba(16, 27, 52, 0.97)";
      } else {
        lctx.shadowColor = "rgba(2, 6, 18, 0.58)";
        lctx.shadowBlur = 12;
        lctx.shadowOffsetY = 3;
        lctx.fillStyle = "rgba(9, 14, 28, 0.90)";
      }
      lctx.beginPath();
      if (lctx.roundRect) {
        lctx.roundRect(bx, by, bw, bh, r);
      } else {
        lctx.rect(bx, by, bw, bh);
      }
      lctx.fill();
      lctx.shadowColor = "transparent";

      if (isSpeaking) {
        lctx.save();
        lctx.globalAlpha = alpha * 0.08;
        lctx.fillStyle = lineCol;
        lctx.beginPath();
        if (lctx.roundRect) lctx.roundRect(bx, by, bw, bh, r);
        else lctx.rect(bx, by, bw, bh);
        lctx.fill();
        lctx.restore();
      }

      // Crisp accent-tinted glass border
      lctx.strokeStyle = isSpeaking ? lineCol : (accent || "rgba(148, 163, 184, 0.55)");
      lctx.lineWidth = isSpeaking ? 2.4 : 1.15;
      lctx.beginPath();
      if (lctx.roundRect) {
        lctx.roundRect(bx, by, bw, bh, r);
      } else {
        lctx.rect(bx, by, bw, bh);
      }
      lctx.stroke();

      // Event glyph on left + crisp larger label
      lctx.textBaseline = "middle";
      lctx.textAlign = "center";
      lctx.font = "700 13px system-ui, sans-serif";
      lctx.fillStyle = lineCol;
      lctx.fillText(icon || "•", bx + 15, cy + 0.5);

      lctx.textAlign = "left";
      lctx.font = isSpeaking
        ? "700 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif"
        : "600 13.5px system-ui, -apple-system, BlinkMacSystemFont, sans-serif";
      lctx.fillStyle = isSpeaking ? "#ffffff" : "#f1f5f9";
      const lineH = 17;
      const startY = cy - ((lines.length - 1) * lineH) * 0.5 + 0.5;
      for (let i = 0; i < lines.length; i++) {
        lctx.fillText(lines[i], bx + 26, startY + i * lineH);
      }

      if (isSpeaking) {
        const eqX = bx + bw - 16;
        lctx.fillStyle = lineCol;
        for (let b = 0; b < 3; b++) {
          const wave = 0.5 + 0.5 * Math.sin(nowSec * 10 + b * 2.1);
          const barH = 4 + wave * 9;
          const barX = eqX + b * 3.6;
          const barY = cy - barH * 0.5;
          lctx.beginPath();
          if (lctx.roundRect) lctx.roundRect(barX, barY, 2.2, barH, 1.1);
          else lctx.rect(barX, barY, 2.2, barH);
          lctx.fill();
        }
      }
      lctx.restore();
    }

    _getHallFacing(i) {
      return ((i % 3) - 1) * 0.16 + (i >= 3 ? -0.05 : 0.05);
    }

    _ensureCitySignTextures(sim) {
      const spots = sim.hotspots;
      const key = spots.map((s) => `${s.id}:${s.name}:${s.flag?.id || ""}:${s.flag?.c1 || ""}:${s.flag?.c2 || ""}:${s.flag?.c3 || ""}`).join("|");
      if (this.citySignKey === key && this.citySignTextures.length === spots.length) return;

      const gl = this.gl;
      for (let i = 0; i < this.citySignTextures.length; i++) {
        if (this.citySignTextures[i]) gl.deleteTexture(this.citySignTextures[i]);
      }
      this.citySignTextures = [];
      this.citySignKey = key;

      const canvas = this._signCanvas || (this._signCanvas = document.createElement("canvas"));
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext("2d");

      const drawBottomArcText = (label, radius, maxArcRad) => {
        let fontSize = 40;
        let tracking = 3;
        let widths = [];
        let totalArc = 0;
        const measureArc = (fs) => {
          ctx.font = `700 ${fs}px system-ui, sans-serif`;
          widths = new Array(label.length);
          let pxLen = 0;
          for (let k = 0; k < label.length; k++) {
            const cw = ctx.measureText(label[k]).width;
            widths[k] = cw;
            pxLen += cw + (k < label.length - 1 ? tracking : 0);
          }
          totalArc = pxLen / radius;
        };
        measureArc(fontSize);
        while (totalArc > maxArcRad && fontSize > 24) {
          fontSize -= 2;
          tracking = Math.max(1.5, tracking - 0.3);
          measureArc(fontSize);
        }

        ctx.save();
        ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "rgba(236, 246, 255, 0.96)";
        ctx.shadowColor = "rgba(2, 6, 16, 0.85)";
        ctx.shadowBlur = 6;

        let theta = Math.PI * 0.5 + totalArc * 0.5;
        for (let k = 0; k < label.length; k++) {
          const stepPx = widths[k] + (k < label.length - 1 ? tracking : 0);
          const charCenterTheta = theta - (widths[k] * 0.5) / radius;
          const gx = 256 + Math.cos(charCenterTheta) * radius;
          const gy = 256 + Math.sin(charCenterTheta) * radius;
          ctx.save();
          ctx.translate(gx, gy);
          ctx.rotate(charCenterTheta - Math.PI * 0.5);
          ctx.fillText(label[k], 0, 0);
          ctx.restore();
          theta -= stepPx / radius;
        }
        ctx.restore();
      };

      for (let i = 0; i < spots.length; i++) {
        const spot = spots[i];
        ctx.clearRect(0, 0, 512, 512);

        const rIn = 156;
        const rOut = 242;
        const rMid = (rIn + rOut) * 0.5;

        // Annular engraved inlaid medallion ring around the City Hall
        ctx.save();
        ctx.fillStyle = "rgba(7, 12, 26, 0.22)";
        ctx.beginPath();
        ctx.arc(256, 256, rOut, 0, Math.PI * 2, false);
        ctx.arc(256, 256, rIn, 0, Math.PI * 2, true);
        ctx.fill("evenodd");

        ctx.strokeStyle = "rgba(154, 206, 232, 0.32)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(256, 256, rOut, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(256, 256, rIn, 0, Math.PI * 2);
        ctx.stroke();

        // Subtle rear compass-diamond ornament behind building
        ctx.fillStyle = "rgba(186, 224, 244, 0.45)";
        ctx.beginPath();
        ctx.moveTo(256, 256 - rMid - 8);
        ctx.lineTo(256 + 6, 256 - rMid);
        ctx.lineTo(256, 256 - rMid + 8);
        ctx.lineTo(256 - 6, 256 - rMid);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const label = spot.name.toUpperCase();
        // Front camera-facing arc centered at bottom (+Z toward viewer)
        drawBottomArcText(label, rMid, 1.55);

        // Symmetrical front-left & front-right heraldic city flags on the visible semicircle
        if (spot.flag) {
          const flagW = 60;
          const flagH = 38;
          const drawFramedFlag = (fx, fy) => {
            ctx.save();
            ctx.strokeStyle = "rgba(226, 238, 250, 0.55)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            if (ctx.roundRect) {
              ctx.roundRect(fx - 1, fy - 1, flagW + 2, flagH + 2, 6);
            } else {
              ctx.rect(fx - 1, fy - 1, flagW + 2, flagH + 2);
            }
            ctx.stroke();
            ctx.restore();
            this._drawCityFlag(ctx, spot.flag, fx, fy, flagW, flagH);
          };
          const leftTh = Math.PI * 0.5 + 1.16;
          const rightTh = Math.PI * 0.5 - 1.16;
          drawFramedFlag(256 + Math.cos(leftTh) * rMid - flagW * 0.5, 256 + Math.sin(leftTh) * rMid - flagH * 0.5);
          drawFramedFlag(256 + Math.cos(rightTh) * rMid - flagW * 0.5, 256 + Math.sin(rightTh) * rMid - flagH * 0.5);
        }

        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (this.anisoExt && this.maxAniso > 1) {
          gl.texParameterf(gl.TEXTURE_2D, this.anisoExt.TEXTURE_MAX_ANISOTROPY_EXT, this.maxAniso);
        }
        this.citySignTextures.push(tex);
      }
    }

    _drawCityFlag(ctx, flag, x, y, w, h) {
      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, Math.max(2, h * 0.14));
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.clip();

      ctx.fillStyle = flag.c1;
      ctx.fillRect(x, y, w, h);

      if (flag.pattern === "bicolor-sun") {
        ctx.fillStyle = flag.c2;
        ctx.fillRect(x, y + h * 0.5, w, h * 0.5);
        ctx.fillStyle = flag.c3;
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.24, 0, Math.PI * 2);
        ctx.fill();
      } else if (flag.pattern === "triband-diamond") {
        ctx.fillStyle = flag.c2;
        ctx.fillRect(x, y + h * 0.3, w, h * 0.4);
        ctx.fillStyle = flag.c3;
        ctx.beginPath();
        ctx.moveTo(x + w * 0.5, y + h * 0.18);
        ctx.lineTo(x + w * 0.66, y + h * 0.5);
        ctx.lineTo(x + w * 0.5, y + h * 0.82);
        ctx.lineTo(x + w * 0.34, y + h * 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (flag.pattern === "sash-chevron") {
        ctx.fillStyle = flag.c2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w * 0.52, y + h * 0.5);
        ctx.lineTo(x, y + h);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = flag.c3;
        ctx.beginPath();
        ctx.arc(x + w * 0.22, y + h * 0.5, h * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else if (flag.pattern === "cross-star") {
        ctx.fillStyle = flag.c2;
        ctx.fillRect(x + w * 0.38, y, w * 0.24, h);
        ctx.fillRect(x, y + h * 0.36, w, h * 0.28);
        ctx.fillStyle = flag.c3;
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.15, 0, Math.PI * 2);
        ctx.fill();
      } else if (flag.pattern === "bicolor-crescent") {
        ctx.fillStyle = flag.c2;
        ctx.fillRect(x + w * 0.45, y, w * 0.55, h);
        ctx.fillStyle = flag.c3;
        ctx.beginPath();
        ctx.arc(x + w * 0.46, y + h * 0.5, h * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = flag.c2;
        ctx.beginPath();
        ctx.arc(x + w * 0.54, y + h * 0.44, h * 0.23, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = flag.c2;
        ctx.fillRect(x, y + h * 0.22, w, h * 0.18);
        ctx.fillRect(x, y + h * 0.60, w, h * 0.18);
        ctx.strokeStyle = flag.c3;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(x + w * 0.5, y + h * 0.5, h * 0.22, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      if (ctx.roundRect) {
        ctx.roundRect(x, y, w, h, Math.max(2, h * 0.14));
      } else {
        ctx.rect(x, y, w, h);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  SocietyRenderer._buildMaleFigurineGeometry = buildMaleFigurineGeometry;
  SocietyRenderer._buildFemaleFigurineGeometry = buildFemaleFigurineGeometry;
  SocietyRenderer._FIG_VS = FIG_VS;
  SocietyRenderer._FIG_FS = FIG_FS;
  SocietyRenderer._lookSeedFor = lookSeedFor;
  SocietyRenderer._buildCityHallGeometry = buildCityHallGeometry;
  SocietyRenderer._buildFaithFinialGeometry = buildFaithFinialGeometry;
  SocietyRenderer._HALL_VS = HALL_VS;
  SocietyRenderer._HALL_FS = HALL_FS;
  globalScope.SocietyRenderer = SocietyRenderer;
  globalScope.getAgentRgb = getAgentRgb;
})(typeof window !== "undefined" ? window : globalThis);
