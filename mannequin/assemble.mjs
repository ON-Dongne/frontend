import { Mesh, VectorKeyframeTrack, QuaternionKeyframeTrack, Quaternion, Vector3 } from 'three'

// Keep the wheels grounded as the pelvis bobs. The cane follows the left hand.
function assistedWalk(original, skeleton, walker) {
  const clip = original.clone()
  const pelvis = skeleton.getBoneByName('Pelvis')
  const hip = clip.tracks.find(t => t.name === 'Pelvis.position')
  const motion = hip.createInterpolant()
  const times = hip.times
  const scale = pelvis.position.y / .79
  const axis = new Vector3(1,0,0)
  for (const side of walker ? ['L','R'] : ['L']) {
    const arm = skeleton.getBoneByName('Arm'+side)
    const forearm = skeleton.getBoneByName('Forearm'+side)
    clip.tracks = clip.tracks.filter(t => ![arm.name+'.quaternion',forearm.name+'.quaternion'].includes(t.name))
    const armPositions=[], rotations=[], cane=[]
    for (const t of times) {
      const phase = t / clip.duration
      const angle = walker ? -.14 : .34*Math.cos(2*Math.PI*phase)
      const lift = walker ? 0 : scale*.032*Math.max(0,Math.sin(2*Math.PI*phase))**2
      const drop = pelvis.position.y-motion.evaluate(t)[1]
      const reach = .28*scale
      const bend = new Quaternion().setFromAxisAngle(axis,angle)
      rotations.push(...forearm.quaternion.clone().multiply(bend).toArray())
      const {x,y,z}=arm.position
      armPositions.push(x,y+drop+lift-reach*(1-Math.cos(angle)),z)
      cane.push(0,lift,-reach*Math.sin(angle))
    }
    clip.tracks.push(new VectorKeyframeTrack(arm.name+'.position',times,armPositions),
      new QuaternionKeyframeTrack(forearm.name+'.quaternion',times,rotations))
    if (!walker) clip.tracks.push(new VectorKeyframeTrack('Cane.position',times,cane))
  }
  // Preserve the foot contact sequence and allow longer support with a cane or walker.
  // Some imported tracks share a time buffer, so allocate each scaled array independently.
  const pace = walker ? .8 : .9
  for (const track of clip.tracks) track.times=track.times.map(t=>t/pace)
  return clip.resetDuration()
}

// Consume freshly loaded assets. Clone cached instances with SkeletonUtils.clone first.
export function assemble(base, parts, shape = 'AVERAGE') {
  const body = base.scene.getObjectByName('Body')
  const skeleton = body.skeleton
  const meshes = [body]
  for (const part of parts) {
    const pieces = []
    part.scene.traverse(o => { if (o.isSkinnedMesh) pieces.push(o) })
    for (const mesh of pieces) {
      if (mesh.skeleton.bones.some((b, i) => b.name !== skeleton.bones[i]?.name ||
          mesh.skeleton.boneInverses[i].elements.some((v, j) =>
            Math.abs(v - skeleton.boneInverses[i].elements[j]) > 0.0001))) {
        throw new Error('Incompatible skeleton: ' + mesh.name)
      }
      if (['Walker','Wheels','Cane'].includes(mesh.name)) {
        const prop = new Mesh(mesh.geometry,mesh.material)
        prop.name = mesh.name
        prop.morphTargetDictionary = mesh.morphTargetDictionary
        body.parent.add(prop)
        meshes.push(prop)
        continue
      }
      body.parent.add(mesh)
      mesh.bind(skeleton, body.bindMatrix)
      if (['Forearms','BareArms','Calves','Calves_Skirt','Feet'].includes(mesh.name)) mesh.material = body.material
      meshes.push(mesh)
    }
  }
  const has = name => meshes.some(m => m.name === name)
  const boots = has('Shaft')
  const longOuter = has('CoatFront') || has('LongQuilt')
  const grip = (name,active) => {
    const i = body.morphTargetDictionary?.[name]
    if(i !== undefined) body.morphTargetInfluences[i] = Number(active)
  }
  grip('GRIP_L',has('Walker') || has('Cane'))
  grip('GRIP_R',has('Walker') || has('Handbag'))
  function setShape(value) {
    for (const o of meshes) {
      const under = o.morphTargetDictionary?.UNDER_COAT
      if (under !== undefined) o.morphTargetInfluences[under] = Number(longOuter)
      const tuck = o.morphTargetDictionary?.TUCKED
      if (tuck !== undefined) o.morphTargetInfluences[tuck] = Number(boots)
      for (const key of ['THIN','HEAVY']) {
        const i = o.morphTargetDictionary?.[key]
        if (i !== undefined) o.morphTargetInfluences[i] = Number(value === key)
      }
    }
  }
  setShape(shape)
  const walk = base.animations.find(a => a.name === 'WalkCentered')
  const clip = has('Walker') || has('Cane') ? assistedWalk(walk,skeleton,has('Walker')) : walk
  return { scene: base.scene, clip, meshes, setShape }
}
