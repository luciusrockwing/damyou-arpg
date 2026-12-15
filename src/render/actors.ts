import * as THREE from 'three';
import type { BossState, EquipSlot, PlayerState } from '../sim/types';
import type { ProceduralTextureSet } from './textures';

export interface KnightRig {
  group: THREE.Group;
  contactShadow: THREE.Mesh;
  update: (
    player: PlayerState,
    equipped: Partial<Record<EquipSlot, string>>,
    contactShadows: boolean,
  ) => void;
  dispose: () => void;
}

export interface SentinelRig {
  group: THREE.Group;
  contactShadow: THREE.Mesh;
  telegraphRing: THREE.Mesh;
  update: (boss: BossState, contactShadows: boolean) => void;
  dispose: () => void;
}

export function createKnightRig(textures: ProceduralTextureSet): KnightRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8d939c, roughness: 0.34, metalness: 0.88 }),
  );
  const darkBrigandineMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2e2a24, roughness: 0.78, metalness: 0.22 }),
  );
  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb79348, roughness: 0.32, metalness: 0.86 }),
  );
  const cloakMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2f3b26, roughness: 0.9, metalness: 0.02 }),
  );
  const slashMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf4dca0,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  // Contact shadow disc
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(0.62, 16)), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  group.add(contactShadow);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Articulated legs
  const legGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.56, 0.21));
  const leftLeg = new THREE.Mesh(legGeo, steelMat);
  leftLeg.position.set(-0.14, 0.28, 0);
  leftLeg.castShadow = true;

  const rightLeg = new THREE.Mesh(legGeo, steelMat);
  rightLeg.position.set(0.14, 0.28, 0);
  rightLeg.castShadow = true;

  // Torso (Brigandine)
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.62, 0.32)), darkBrigandineMat);
  torso.position.y = 0.84;
  torso.castShadow = true;

  // Pauldrons
  const pauldronGeo = trackGeo(new THREE.SphereGeometry(0.17, 10, 8));
  const pLeft = new THREE.Mesh(pauldronGeo, steelMat);
  pLeft.position.set(-0.31, 1.07, 0);
  const pRight = new THREE.Mesh(pauldronGeo, steelMat);
  pRight.position.set(0.31, 1.07, 0);

  // Cloak
  const cloak = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.72, 0.08)), cloakMat);
  cloak.position.set(0, 0.76, -0.21);
  cloak.rotation.x = 0.14;
  cloak.castShadow = true;

  // Helm (Sallet + brass brow band)
  const helmGroup = new THREE.Group();
  helmGroup.position.set(0, 1.32, 0);
  const helmDome = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.17, 0.2, 0.3, 10)), steelMat);
  helmDome.castShadow = true;
  const helmBrow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.19, 0.19, 0.06, 10)), brassMat);
  helmBrow.position.y = 0.04;
  helmGroup.add(helmDome, helmBrow);

  // Right arm + Longsword
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.02, 0);
  const rArmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.42, 0.14)), steelMat);
  rArmMesh.position.y = -0.18;
  rightArm.add(rArmMesh);

  const swordGroup = new THREE.Group();
  swordGroup.position.set(0, -0.36, 0.14);
  swordGroup.rotation.x = Math.PI * 0.42;
  const hilt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 6)), brassMat);
  const guard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.04, 0.06)), brassMat);
  guard.position.y = 0.12;
  const blade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.055, 0.96, 0.018)), steelMat);
  blade.position.y = 0.62;
  blade.castShadow = true;
  swordGroup.add(hilt, guard, blade);
  rightArm.add(swordGroup);

  // Left arm + Heater Shield
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 1.02, 0);
  const lArmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.4, 0.14)), steelMat);
  lArmMesh.position.y = -0.18;
  leftArm.add(lArmMesh);

  const shieldGroup = new THREE.Group();
  shieldGroup.position.set(-0.14, -0.2, 0.14);
  shieldGroup.rotation.y = -0.35;
  const shieldPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.56, 0.44)), steelMat);
  shieldPlate.castShadow = true;
  const shieldBoss = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 8)), brassMat);
  shieldBoss.rotation.z = Math.PI / 2;
  shieldGroup.add(shieldPlate, shieldBoss);
  leftArm.add(shieldGroup);

  // Sword slash arc VFX
  const slashArc = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.95, 1.85, 18, 1, -Math.PI * 0.42, Math.PI * 0.84)),
    slashMat,
  );
  slashArc.rotation.x = -Math.PI / 2;
  slashArc.position.y = 0.92;
  group.add(slashArc);

  bodyPivot.add(leftLeg, rightLeg, torso, pLeft, pRight, cloak, helmGroup, rightArm, leftArm);

  return {
    group,
    contactShadow,
    update(player, equipped, contactShadows) {
      group.position.set(player.x, 0, player.z);
      const targetYaw = Math.atan2(player.facingX, player.facingZ);
      bodyPivot.rotation.y = targetYaw;
      slashArc.rotation.z = targetYaw - Math.PI / 2;
      contactShadow.visible = contactShadows;

      // Sync visible gear with Inventory Equip/Stow!
      swordGroup.visible = Boolean(equipped.weapon);
      shieldGroup.visible = Boolean(equipped.shield);
      helmGroup.visible = Boolean(equipped.helm);
      cloak.visible = Boolean(equipped.cloak);

      // Hit flash feedback
      const flash = player.hitFlashTimer > 0;
      steelMat.emissive.setHex(flash ? 0xaa3020 : 0x000000);
      darkBrigandineMat.emissive.setHex(flash ? 0xaa3020 : 0x000000);

      // Gait synced to actual distance traveled
      const gait = player.action === 'move' || player.action === 'block' ? Math.sin(player.distanceMoved * 3.6) : 0;
      leftLeg.rotation.x = gait * 0.55;
      rightLeg.rotation.x = -gait * 0.55;

      // Reset poses
      bodyPivot.position.y = Math.abs(gait) * 0.05;
      bodyPivot.rotation.x = 0;
      bodyPivot.rotation.z = 0;
      rightArm.rotation.set(0, 0, 0);
      leftArm.rotation.set(0, 0, 0);
      slashMat.opacity = 0;

      if (player.action === 'quick_cut') {
        const p = player.actionTimer / (player.actionDuration || 0.37);
        const swing = p < 0.28 ? -0.9 : Math.sin(((p - 0.28) / 0.72) * Math.PI) * 1.45;
        rightArm.rotation.x = -0.9 + swing * 0.6;
        rightArm.rotation.y = -1.1 + swing * 1.8;
        slashMat.opacity = p > 0.22 && p < 0.65 ? 0.68 : 0;
        slashMat.color.setHex(0xf4dca0);
      } else if (player.action === 'heavy_strike') {
        const p = player.actionTimer / (player.actionDuration || 0.63);
        const swing = p < 0.38 ? -1.4 : Math.sin(((p - 0.38) / 0.62) * Math.PI) * 2.1;
        rightArm.rotation.x = -1.6 + swing * 1.1;
        bodyPivot.rotation.x = p < 0.38 ? -0.15 : 0.22;
        slashMat.opacity = p > 0.36 && p < 0.72 ? 0.85 : 0;
        slashMat.color.setHex(0xffb454);
      } else if (player.action === 'dodge') {
        const p = player.actionTimer / (player.actionDuration || 0.34);
        bodyPivot.rotation.x = p * Math.PI * 2;
        bodyPivot.position.y = Math.sin(p * Math.PI) * 0.35;
      } else if (player.action === 'block') {
        leftArm.rotation.y = -0.85;
        leftArm.rotation.x = -0.55;
        bodyPivot.position.y -= 0.04;
      } else if (player.action === 'parry') {
        leftArm.rotation.y = -1.05;
        leftArm.rotation.x = -0.85;
        rightArm.rotation.x = -0.55;
      } else if (player.action === 'ko') {
        bodyPivot.rotation.x = -Math.PI / 2;
        bodyPivot.position.y = 0.25;
      }
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export function createSentinelRig(textures: ProceduralTextureSet): SentinelRig {
  const group = new THREE.Group();
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const armorMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x3b4036, roughness: 0.48, metalness: 0.76 }),
  );
  const hornMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.65, metalness: 0.28 }),
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8f743b, roughness: 0.35, metalness: 0.85 }),
  );
  const eyeGlowMat = trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff8c2b }),
  );
  const telegraphMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xd94e2a,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadowMap,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    }),
  );
  const contactShadow = new THREE.Mesh(trackGeo(new THREE.CircleGeometry(1.18, 20)), shadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.025;
  group.add(contactShadow);

  const telegraphRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(2.1, 3.0, 28)), telegraphMat);
  telegraphRing.rotation.x = -Math.PI / 2;
  telegraphRing.position.y = 0.035;
  group.add(telegraphRing);

  const bodyPivot = new THREE.Group();
  group.add(bodyPivot);

  // Heavy greaves
  const legGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.88, 0.34));
  const leftLeg = new THREE.Mesh(legGeo, armorMat);
  leftLeg.position.set(-0.26, 0.44, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, armorMat);
  rightLeg.position.set(0.26, 0.44, 0);
  rightLeg.castShadow = true;

  // Towering cuirass + waist tassets
  const torso = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 1.02, 0.56)), armorMat);
  torso.position.y = 1.38;
  torso.castShadow = true;

  const chestBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.96, 0.14, 0.59)), goldTrimMat);
  chestBand.position.y = 1.48;

  // Massive horned pauldrons
  const pauldronGeo = trackGeo(new THREE.DodecahedronGeometry(0.34, 0));
  const pLeft = new THREE.Mesh(pauldronGeo, armorMat);
  pLeft.position.set(-0.62, 1.78, 0);
  pLeft.castShadow = true;
  const pRight = new THREE.Mesh(pauldronGeo, armorMat);
  pRight.position.set(0.62, 1.78, 0);
  pRight.castShadow = true;

  // Horned Helm
  const helmGroup = new THREE.Group();
  helmGroup.position.set(0, 2.1, 0);
  const head = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 0.42, 8)), armorMat);
  head.castShadow = true;
  const visorGlow = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.06, 0.08)), eyeGlowMat);
  visorGlow.position.set(0, 0.02, 0.24);

  const hornCurveL = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.2, 0.1, 0),
    new THREE.Vector3(-0.46, 0.34, 0.08),
    new THREE.Vector3(-0.34, 0.68, 0.22),
  ]);
  const hornCurveR = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.2, 0.1, 0),
    new THREE.Vector3(0.46, 0.34, 0.08),
    new THREE.Vector3(0.34, 0.68, 0.22),
  ]);
  const hornL = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(hornCurveL, 8, 0.065, 6, false)), hornMat);
  const hornR = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(hornCurveR, 8, 0.065, 6, false)), hornMat);
  helmGroup.add(head, visorGlow, hornL, hornR);

  // Right Arm + Sentinel Greatsword
  const rightArm = new THREE.Group();
  rightArm.position.set(0.62, 1.7, 0);
  const rArmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.72, 0.24)), armorMat);
  rArmMesh.position.y = -0.34;
  rightArm.add(rArmMesh);

  const greatSword = new THREE.Group();
  greatSword.position.set(0, -0.66, 0.18);
  greatSword.rotation.x = Math.PI * 0.44;
  const gHilt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6)), goldTrimMat);
  const gGuard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.52, 0.07, 0.1)), goldTrimMat);
  gGuard.position.y = 0.22;
  const gBlade = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 1.85, 0.04)), armorMat);
  gBlade.position.y = 1.15;
  gBlade.castShadow = true;
  greatSword.add(gHilt, gGuard, gBlade);
  rightArm.add(greatSword);

  // Left Arm (spiked gauntlet)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.62, 1.7, 0);
  const lArmMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.24, 0.7, 0.24)), armorMat);
  lArmMesh.position.y = -0.32;
  leftArm.add(lArmMesh);

  bodyPivot.add(leftLeg, rightLeg, torso, chestBand, pLeft, pRight, helmGroup, rightArm, leftArm);

  return {
    group,
    contactShadow,
    telegraphRing,
    update(boss, contactShadows) {
      group.position.set(boss.x, 0, boss.z);
      const yaw = Math.atan2(boss.facingX, boss.facingZ);
      bodyPivot.rotation.y = yaw;
      contactShadow.visible = contactShadows;

      const flash = boss.hitFlashTimer > 0;
      const windup = boss.action === 'windup_sweep' || boss.action === 'windup_slam';
      armorMat.emissive.setHex(flash ? 0xffffff : windup ? 0x451208 : 0x000000);
      armorMat.emissiveIntensity = flash ? 0.65 : windup ? 0.45 : 0;

      // Telegraph danger ring on floor during windup
      if (windup) {
        const p = boss.actionTimer / (boss.actionDuration || 0.56);
        telegraphMat.opacity = 0.25 + p * 0.55;
        const sc = boss.action === 'windup_slam' ? 1.05 : 0.92;
        telegraphRing.scale.set(sc, sc, 1);
      } else {
        telegraphMat.opacity = 0;
      }

      const gait = boss.action === 'stalk' ? Math.sin(boss.distanceMoved * 2.4) : 0;
      leftLeg.rotation.x = gait * 0.42;
      rightLeg.rotation.x = -gait * 0.42;
      bodyPivot.position.y = Math.abs(gait) * 0.04;
      bodyPivot.rotation.x = 0;
      bodyPivot.rotation.z = 0;
      rightArm.rotation.set(0, 0, 0);
      leftArm.rotation.set(0, 0, 0);

      if (boss.action === 'windup_sweep') {
        const p = boss.actionTimer / (boss.actionDuration || 0.56);
        rightArm.rotation.y = -1.4 * p;
        rightArm.rotation.x = -0.7 * p;
      } else if (boss.action === 'active_sweep') {
        const p = boss.actionTimer / (boss.actionDuration || 0.16);
        rightArm.rotation.y = -1.4 + p * 2.7;
        rightArm.rotation.x = -0.6;
      } else if (boss.action === 'windup_slam') {
        const p = boss.actionTimer / (boss.actionDuration || 0.72);
        rightArm.rotation.x = -2.2 * p;
        leftArm.rotation.x = -1.8 * p;
        bodyPivot.position.y = p * 0.24;
      } else if (boss.action === 'active_slam') {
        rightArm.rotation.x = 0.55;
        leftArm.rotation.x = 0.45;
        bodyPivot.rotation.x = 0.25;
      } else if (boss.action === 'staggered') {
        bodyPivot.rotation.x = 0.32;
        bodyPivot.rotation.z = 0.14;
        rightArm.rotation.x = 0.5;
        leftArm.rotation.x = 0.4;
      } else if (boss.action === 'ko') {
        const p = Math.min(1, boss.actionTimer / 0.65);
        bodyPivot.rotation.z = -p * (Math.PI * 0.48);
        bodyPivot.rotation.x = p * 0.28;
        bodyPivot.position.y = (1 - p) * 0.15 + 0.34;
        contactShadow.scale.set(1.2, 0.85, 1);
      }
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
