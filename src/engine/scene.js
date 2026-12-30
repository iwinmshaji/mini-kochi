import * as THREE from 'three'
import { OX, OY, UNIT, clamp, smooth, toMetres } from './geo.js'
import { shared, rainMaterial } from './shade.js'
import { City } from './city.js'
import { Metro } from './metro.js'

const v3 = new THREE.Vector3()
const srgb = (target, c) => target.setRGB(c[0], c[1], c[2])

export class Scene {
  constructor(track, stations, { mobile = false } = {}) {
    this.id = 'mini-kochi'
    this.type = 'custom'
    this.renderingMode = '3d'
    this.mobile = mobile
    this.scene = new THREE.Scene()
    this.camera = new THREE.Camera()
    this.metro = new Metro(track, stations)
    this.city = new City(mobile ? { detail: 0.45, limit: 12, workers: 1 } : { detail: 1, limit: 26, workers: 2 })
    this.sun = new THREE.DirectionalLight()
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(mobile ? 1024 : 2048)
    this.sun.shadow.camera.up.set(0, 0, 1)
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.normalBias = 1.2
    this.sun.shadow.radius = 3
    this.sky = new THREE.HemisphereLight()
    this.sky.position.set(0, 0, 1)
    this.shade = new THREE.ShadowMaterial({ transparent: true, depthWrite: false })
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shade)
    this.ground.receiveShadow = true
    this.ground.renderOrder = -1
    this.scene.add(this.metro.group, this.city.group, this.sun, this.sun.target, this.sky, this.ground)
    this.rainScene = new THREE.Scene()
    this.rainMaterial = rainMaterial()
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.rainMaterial)
    quad.frustumCulled = false
    this.rainScene.add(quad)
    this.model = new THREE.Matrix4().makeTranslation(OX, OY, 0).scale(new THREE.Vector3(UNIT, -UNIT, UNIT))
    this.frame = 0
    this.shadowEvery = 4
    this.trees = true
    this.focus = [0, 0]
    this.looked = [1e9, 1e9, 0]
  }
  onAdd(map, gl) {
    this.map = map
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl, antialias: true })
    this.renderer.autoClear = false
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.shadowMap.autoUpdate = false
  }
  paint(p, sunAt) {
    this.palette = p
    srgb(shared.uHaze.value, p.haze)
    srgb(shared.uWater.value, p.water)
    srgb(shared.uSky.value, p.top.map((v, i) => (v + p.haze[i]) / 2))
    srgb(shared.uSunCol.value, p.light).multiplyScalar(clamp(p.power / 3, 0, 1))
    shared.uLit.value = p.lit
    shared.uGlow.value = p.glow
    shared.uRain.value = p.rain
    this.sun.color.setRGB(...p.light, THREE.SRGBColorSpace)
    this.sky.color.setRGB(...p.ambUp, THREE.SRGBColorSpace)
    this.sky.groundColor.setRGB(...p.ambDown, THREE.SRGBColorSpace)
    this.sky.intensity = p.amb * 1.25
    const day = sunAt.z > 0
    if (day) this.dir = new THREE.Vector3(sunAt.x, sunAt.y, Math.max(sunAt.z, 0.17)).normalize()
    else this.dir = new THREE.Vector3(-0.45, 0.35, 0.82).normalize()
    this.sun.intensity = p.power * (day ? smooth(0, 5, p.altitude) * 0.75 + 0.25 : smooth(0, 7, -p.altitude))
    shared.uSunDir.value.copy(this.dir)
    this.shade.color.setRGB(p.land[0] * 0.2, p.land[1] * 0.22, p.land[2] * 0.42, THREE.SRGBColorSpace)
    this.dark = (day ? 0.5 : 0.42) * (1 - Math.max(p.rain * 0.6, 0)) * smooth(0, 4, Math.abs(p.altitude))
    this.stale = true
  }
  shadows(radius) {
    const s = this.sun
    const size = radius * 2 / s.shadow.mapSize.x
    const fx = Math.round(this.focus[0] / size / 8) * size * 8
    const fy = Math.round(this.focus[1] / size / 8) * size * 8
    s.target.position.set(fx, fy, 0)
    s.position.set(fx, fy, 0).addScaledVector(this.dir, 6000)
    const c = s.shadow.camera
    if (c.right !== radius) {
      c.left = c.bottom = -radius
      c.right = c.top = radius
      c.near = 100
      c.far = 12000
      c.updateProjectionMatrix()
    }
    this.ground.position.set(fx, fy, 0.35)
    this.ground.scale.set(radius * 1.9, radius * 1.9, 1)
  }
  render(gl, args) {
    const { map, camera, renderer, metro } = this
    const now = performance.now()
    const zoom = map.getZoom()
    const centre = map.getCenter()
    const [cx, cy] = toMetres(centre.lng, centre.lat)
    const pitch = map.getPitch()
    const b = map.getBearing() * Math.PI / 180
    const mpp = 78271.517 * Math.cos(centre.lat * Math.PI / 180) / 2 ** zoom
    const ahead = clamp(mpp * 520 * Math.tan(pitch * Math.PI / 180) * 0.8, 0, 2400)
    this.focus = [cx + Math.sin(b) * ahead, cy + Math.cos(b) * ahead]
    shared.uFocus.value.set(cx + Math.sin(b) * ahead * 1.2, cy + Math.cos(b) * ahead * 1.2)
    const reach = this.mobile ? 3000 : 4600
    shared.uFar.value = reach
    shared.uNear.value = reach * 0.66
    camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(this.model)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    v3.set(0, 0, -1).applyMatrix4(camera.projectionMatrixInverse)
    shared.uCam.value.copy(v3)
    const e = camera.projectionMatrix.elements
    this.w0 = e[3] * cx + e[7] * cy + e[15]
    shared.uPixel.value = this.w0 / mpp * renderer.getPixelRatio() * (map.getPixelRatio?.() || devicePixelRatio)
    shared.uTime.value = this.still ? 3 : now / 1000 % 3600

    const scale = 3 * clamp(2 ** ((15.4 - zoom) * 0.92), 0.62, 2.8)
    metro.trainScale = 3 * clamp(2 ** ((15.4 - zoom) * 0.92), 0.62, 4.6)
    if (metro.resize(scale)) this.stale = true
    metro.update(this.running || [])
    if (Math.hypot(this.focus[0] - this.looked[0], this.focus[1] - this.looked[1]) > 260 || Math.abs(zoom - this.looked[2]) > 0.6) {
      this.looked = [...this.focus, zoom]
      this.city.look(this.focus[0], this.focus[1], reach)
    }
    if (this.city.update(now, this.palette.glow > 0.02, this.trees && zoom > 13.1)) this.stale = true
    metro.lamps.visible = metro.lights.visible = this.palette.glow > 0.02

    const radius = Math.round(clamp(mpp * 1150, 900, 4200) / 300) * 300
    this.shadows(radius)
    this.sun.shadow.intensity = this.shadowEvery === Infinity ? 0 : smooth(12.7, 13.7, zoom)
    this.ground.visible = zoom > 12.7
    this.shade.opacity = this.dark * this.sun.shadow.intensity
    const canvas = map.getCanvas()
    if (canvas.width !== this.w || canvas.height !== this.h) {
      this.w = canvas.width
      this.h = canvas.height
      renderer.setPixelRatio(1)
      renderer.setSize(this.w, this.h, false)
    }
    renderer.resetState()
    this.frame++
    if ((this.stale && this.shadowEvery < Infinity) || this.frame % this.shadowEvery === 0) {
      renderer.shadowMap.needsUpdate = true
      this.stale = false
    }
    renderer.render(this.scene, camera)
    if (this.palette.rain > 0.02) {
      this.rainMaterial.uniforms.uAspect.value = this.w / this.h
      renderer.render(this.rainScene, camera)
    }
    renderer.resetState()
    if (this.after) this.after()
  }
  dispose() {
    this.city.dispose()
    this.metro.dispose()
    this.sun.shadow.map?.dispose()
    this.ground.geometry.dispose()
    this.shade.dispose()
    this.rainMaterial.dispose()
    this.renderer?.dispose()
  }
  screen(x, y, z) {
    const e = this.camera.projectionMatrix.elements
    const w = e[3] * x + e[7] * y + e[11] * z + e[15]
    if (w <= 0) return null
    const c = this.map.getCanvas()
    return {
      x: ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * c.clientWidth,
      y: (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * c.clientHeight,
      far: w / this.w0
    }
  }
}
