/**
 * generator.js - Prompt Generation Engine for Aluna Prompt Studio (Web Edition)
 * Zero-dependency, purely client-side logic ported from generator.py, presets.py,
 * wardrobe.py, and character_traits.py.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PromptGeneratorEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function _cleanSingleOutfitLabel(raw) {
    return String(raw || '')
      .trim()
      .replace(/^\d+[A-Za-z]?\.\s*/, '')
      .replace(/^\[[^\]]+\]\s*/, '')
      .replace(/\s*\((?:Outfit\s+[^)]+|Default|Rekomendasi Utama|Standalone[^)]*|Bab\s+[^)]+)\)\s*$/i, '')
      .replace(/["']/g, '')
      .trim();
  }

  function formatSheetOutfitLabel(outfitName) {
    const text = String(outfitName || '').trim();
    if (!text) return 'Aluna Signature Outfit';

    const lines = text.split(/\r?\n/).map(ln => ln.trim()).filter(Boolean);
    if (lines.length > 1 || lines.some(ln => /^(?:Atasan|Bawahan|Layer|Alas Kaki)/.test(ln))) {
      let topLabel = '';
      let bottomLabel = '';
      for (const ln of lines) {
        if (ln.startsWith('Atasan')) {
          const val = ln.includes(':') ? ln.split(':').slice(1).join(':').trim() : ln;
          topLabel = _cleanSingleOutfitLabel(val);
        } else if (ln.startsWith('Bawahan:') && !ln.includes('[Menyatu')) {
          const val = ln.split(':').slice(1).join(':').trim();
          bottomLabel = _cleanSingleOutfitLabel(val);
        }
      }
      const parts = [topLabel, bottomLabel].filter(Boolean);
      if (parts.length) return parts.join(' + ');
    }

    const cleaned = _cleanSingleOutfitLabel(text.replace(/^[✨\s]+/, ''));
    if (!cleaned || cleaned.includes('Kustom Modular')) {
      return 'Custom Modular Outfit';
    }
    return cleaned;
  }

  function getRandomItem(array) {
    if (!array || array.length === 0) return null;
    return array[Math.floor(Math.random() * array.length)];
  }

  // --- Dynamic Trait Binding (Full 7 Traits + Hijab Guard) ---
  const HIJAB_NEGATIVE_TOKENS = 'exposed hair, bangs, hair strands, visible neck, cleavage';

  function _cleanFragment(text) {
    return String(text || '').trim().replace(/\.+$/, '');
  }

  function _shortTraitLabel(name) {
    const cleaned = String(name || '').trim();
    const dotIdx = cleaned.indexOf('.');
    if (dotIdx > 0 && /^\d+$/.test(cleaned.slice(0, dotIdx).trim())) {
      return cleaned.slice(dotIdx + 1).trim();
    }
    return cleaned;
  }

  function _findTraitById(list, id) {
    if (!Array.isArray(list) || !list.length) return null;
    return list.find(item => item.id === id) || list[0];
  }

  function resolveActiveCharacterTraits(refItem, customTraits, traitsData) {
    let source = null;
    if (customTraits && typeof customTraits === 'object' && Object.keys(customTraits).length > 0) {
      source = customTraits;
    } else if (refItem && refItem.extra && refItem.extra.traits && typeof refItem.extra.traits === 'object' && Object.keys(refItem.extra.traits).length > 0) {
      source = refItem.extra.traits;
    }
    if (!source) return null;

    const t = traitsData || {};
    const hairObj = _findTraitById(t.hairstyles, source.hairstyle_id);
    const colorObj = _findTraitById(t.hair_colors, source.hair_color_id);
    const faceObj = _findTraitById(t.face_shapes, source.face_shape_id);
    const skinObj = _findTraitById(t.skin_complexions, source.complexion_id || source.skin_complexion_id);
    const eyeObj = _findTraitById(t.eye_types, source.eye_type_id);
    const detailObj = _findTraitById(t.facial_details, source.facial_detail_id);
    const exprObj = _findTraitById(t.expressions, source.expression_id);

    const hairPrompt = _cleanFragment(source.hairstyle_prompt) || _cleanFragment(hairObj && hairObj.prompt_fragment);
    let isHijab = typeof source.is_hijab === 'boolean'
      ? source.is_hijab
      : Boolean(hairObj && hairObj.extra && hairObj.extra.is_hijab);
    if (!isHijab && /\bhijab\b/i.test(hairPrompt)) {
      isHijab = true;
    }

    const colorPrompt = _cleanFragment(source.hair_color_prompt) || _cleanFragment(colorObj && colorObj.prompt_fragment);
    const facePrompt = _cleanFragment(source.face_shape_prompt) || _cleanFragment(faceObj && faceObj.prompt_fragment);
    const skinPrompt = _cleanFragment(source.complexion_prompt) || _cleanFragment(skinObj && skinObj.prompt_fragment);
    const eyePrompt = _cleanFragment(source.eye_type_prompt) || _cleanFragment(eyeObj && eyeObj.prompt_fragment);
    const detailPrompt = _cleanFragment(source.facial_detail_prompt) || _cleanFragment(detailObj && detailObj.prompt_fragment);
    const exprPrompt = _cleanFragment(source.expression_prompt) || _cleanFragment(exprObj && exprObj.prompt_fragment);

    const hairName = source.hairstyle_name || (hairObj ? hairObj.name : 'Hairstyle');
    const colorName = source.hair_color_name || (colorObj ? colorObj.name : '');
    const faceName = source.face_shape_name || (faceObj ? faceObj.name : '');
    const skinName = source.complexion_name || (skinObj ? skinObj.name : '');
    const eyeName = source.eye_type_name || (eyeObj ? eyeObj.name : '');
    const detailName = source.facial_detail_name || (detailObj ? detailObj.name : '');
    const exprName = source.expression_name || (exprObj ? exprObj.name : '');

    let summary = String(source.summary || '').trim();
    if (!summary) {
      const hairPart = isHijab
        ? `🧕 ${_shortTraitLabel(hairName)}`
        : `💇 ${_shortTraitLabel(hairName)} (${_shortTraitLabel(colorName)})`;
      summary = `${hairPart} | ${_shortTraitLabel(faceName)} | ${_shortTraitLabel(skinName)} | ${_shortTraitLabel(eyeName)} | ${_shortTraitLabel(detailName)} | ${_shortTraitLabel(exprName)}`;
    }

    return {
      hairstyle_id: source.hairstyle_id || (hairObj ? hairObj.id : ''),
      hairstyle_name: hairName,
      hairstyle_prompt: hairPrompt,
      is_hijab: isHijab,
      hair_color_id: source.hair_color_id || (colorObj ? colorObj.id : ''),
      hair_color_name: colorName,
      hair_color_prompt: colorPrompt,
      face_shape_id: source.face_shape_id || (faceObj ? faceObj.id : ''),
      face_shape_name: faceName,
      face_shape_prompt: facePrompt,
      complexion_id: source.complexion_id || source.skin_complexion_id || (skinObj ? skinObj.id : ''),
      complexion_name: skinName,
      complexion_prompt: skinPrompt,
      eye_type_id: source.eye_type_id || (eyeObj ? eyeObj.id : ''),
      eye_type_name: eyeName,
      eye_type_prompt: eyePrompt,
      facial_detail_id: source.facial_detail_id || (detailObj ? detailObj.id : ''),
      facial_detail_name: detailName,
      facial_detail_prompt: detailPrompt,
      expression_id: source.expression_id || (exprObj ? exprObj.id : ''),
      expression_name: exprName,
      expression_prompt: exprPrompt,
      summary,
    };
  }

  function isHijabActive(refItem, customTraits, customHairTrait, traitsData) {
    const activeTraits = resolveActiveCharacterTraits(refItem, customTraits, traitsData);
    if (activeTraits) return Boolean(activeTraits.is_hijab);
    if (customHairTrait && /\bhijab\b/i.test(String(customHairTrait))) return true;
    return false;
  }

  function resolveAlunaPhysicalPrompt(refItem, customHairTrait, concise, presets, customTraits, traitsData) {
    const activeTraits = resolveActiveCharacterTraits(refItem, customTraits, traitsData);
    if (activeTraits) {
      // Aturan Bisnis Hijab & 7 Trait:
      // Demografi & proporsi tubuh kanon terkunci, sementara seluruh 7 trait eksplorasi
      // (kulit, wajah, detail, mata, ekspresi, dan rambut/hijab) diterapkan penuh.
      // Saat hijab aktif, warna rambut diabaikan dan diganti instruksi Headwear & Hijab.
      const lockedDemo = (traitsData && traitsData.locked_demographics) || '23-year-old Sundanese-Indonesian woman named Aluna Arundati Buana (Teh Luna), mojang Priangan';
      const lockedFigure = (traitsData && traitsData.locked_figure_proportions) || '162 cm / 50 kg, slender graceful natural hourglass figure with a flattering tapered waistline, poised posture';
      const lockedConcise = (traitsData && traitsData.locked_figure_concise) || '23-year-old Sundanese woman Aluna Arundati Buana (Teh Luna), 162cm/50kg, slender natural hourglass figure';

      const hairSentence = activeTraits.is_hijab
        ? `Headwear & Hijab: ${activeTraits.hairstyle_prompt}, with hair, ears, and neck completely concealed underneath.`
        : `Hair: ${`${activeTraits.hair_color_prompt} ${activeTraits.hairstyle_prompt}`.trim()}.`;

      if (concise) {
        return `${lockedConcise}. ${activeTraits.complexion_prompt}. ${activeTraits.face_shape_prompt}, ${activeTraits.facial_detail_prompt}, ${activeTraits.eye_type_prompt}. Expression: ${activeTraits.expression_prompt}. ${hairSentence}`;
      }
      return `${lockedDemo}, ${lockedFigure}. Skin & Complexion: ${activeTraits.complexion_prompt}. Facial Structure & Features: ${activeTraits.face_shape_prompt}, ${activeTraits.facial_detail_prompt}. Eyes & Gaze: ${activeTraits.eye_type_prompt}. Expression & Mouth: ${activeTraits.expression_prompt}. ${hairSentence}`;
    }

    const baseline = concise ? presets.aluna_physical_concise : presets.aluna_baseline_physical;
    const canonicalHair = concise ? presets.canonical_hair_concise : presets.canonical_hair_baseline;

    if (!customHairTrait || !customHairTrait.trim()) {
      return baseline;
    }

    const cleanHair = customHairTrait.trim().replace(/\.+$/, '');
    const isHijabLegacy = /\bhijab\b/i.test(cleanHair);
    let hairSentence = '';

    if (isHijabLegacy) {
      hairSentence = `Headwear & Hijab: ${cleanHair}, with hair, ears, and neck completely concealed underneath.`;
      if (baseline.includes(canonicalHair)) {
        return baseline.replace(canonicalHair, hairSentence);
      }
      return `${baseline} ${hairSentence}`;
    }

    if (concise) {
      hairSentence = (cleanHair.charAt(0).toUpperCase() + cleanHair.slice(1)) + '.';
      if (baseline.includes(canonicalHair)) {
        return baseline.replace(canonicalHair, hairSentence);
      }
      return `${baseline} ${hairSentence}`;
    } else {
      if (cleanHair.toLowerCase().startsWith('her ')) {
        hairSentence = `${cleanHair}.`;
      } else {
        hairSentence = `Her ${cleanHair}.`;
      }
      if (baseline.includes(canonicalHair)) {
        return baseline.replace(canonicalHair, hairSentence);
      }
      return `${baseline} ${hairSentence}`;
    }
  }

  class PromptGenerator {
    constructor(presetsData, wardrobeData, traitsData) {
      this.presets = presetsData || window.PROMPT_STUDIO_PRESETS || {};
      this.wardrobe = wardrobeData || window.PROMPT_STUDIO_WARDROBE || {};
      this.traits = traitsData || window.PROMPT_STUDIO_TRAITS || {};

      this._buildLookupMaps();
    }

    _buildLookupMaps() {
      this.outfitMap = new Map((this.presets.outfits || []).map(item => [item.id, item]));
      this.sceneryMap = new Map((this.presets.sceneries || []).map(item => [item.id, item]));
      this.poseMap = new Map((this.presets.poses || []).map(item => [item.id, item]));
      this.angleMap = new Map((this.presets.camera_angles || []).map(item => [item.id, item]));
      this.lightMap = new Map((this.presets.lightings || []).map(item => [item.id, item]));
      this.arMap = new Map((this.presets.aspect_ratios || []).map(item => [item.id, item]));
      this.engineMap = new Map((this.presets.target_engines || []).map(item => [item.id, item]));
      this.loverMap = new Map((this.presets.lover_archetypes || []).map(item => [item.id, item]));
      this.refMap = new Map((this.presets.image_references || []).map(item => [item.id, item]));
      this.artStyleMap = new Map(((this.traits && this.traits.art_styles) || []).map(item => [item.id, item]));

      // Wardrobe maps
      this.innerTopMap = new Map((this.wardrobe.inner_tops || []).map(p => [p.id, p]));
      this.outerTopMap = new Map((this.wardrobe.outer_tops || []).map(p => [p.id, p]));
      this.innerBottomMap = new Map((this.wardrobe.inner_bottoms || []).map(p => [p.id, p]));
      this.outerBottomMap = new Map((this.wardrobe.outer_bottoms || []).map(p => [p.id, p]));
      this.layerAccMap = new Map((this.wardrobe.layer_accessories || []).map(p => [p.id, p]));
      this.footwearMap = new Map((this.wardrobe.footwear || []).map(p => [p.id, p]));

      // Vehicle harmony
      this.vehiclePoses = new Set(this.presets.vehicle_poses || []);
      this.outdoorSceneries = new Set(this.presets.outdoor_parking_sceneries || []);
      this.recAnglesMap = this.presets.pose_recommended_angles || {};
    }

    isVehiclePose(poseId) {
      return this.vehiclePoses.has(poseId);
    }

    isValidVehicleScenery(sceneryId) {
      return this.outdoorSceneries.has(sceneryId);
    }

    getRecommendedAnglesForPose(poseId) {
      return this.recAnglesMap[poseId] || ['medium_shot', 'full_body'];
    }

    getRecommendedPosesForAngle(angleId) {
      const poses = [];
      for (const [pId, angles] of Object.entries(this.recAnglesMap)) {
        if (angles.includes(angleId)) {
          poses.push(pId);
        }
      }
      return poses;
    }

    isPoseAngleCompatible(poseId, angleId) {
      const recs = this.recAnglesMap[poseId] || [];
      return recs.includes(angleId);
    }

    resolveRefString(config) {
      if (config.custom_ref_path && config.custom_ref_path.trim()) {
        return config.custom_ref_path.trim();
      }
      const refItem = this.refMap.get(config.image_ref_id) || (this.presets.image_references ? this.presets.image_references[0] : null);
      return refItem && refItem.prompt_text ? refItem.prompt_text.trim() : '';
    }

    _resolvePromptComponents(config) {
      let outfitPrompt = '';
      let outfitName = '';

      if (config.custom_attire_prompt && config.custom_attire_prompt.trim()) {
        outfitPrompt = config.custom_attire_prompt.trim();
        outfitName = config.custom_attire_name && config.custom_attire_name.trim() ? config.custom_attire_name.trim() : '✨ [Kustom Modular Mix & Match Aktif]';
      } else {
        const outfit = this.outfitMap.get(config.outfit_id) || (this.presets.outfits ? this.presets.outfits[0] : {});
        outfitPrompt = outfit.prompt_text || '';
        outfitName = outfit.name || '';
      }

      const scenery = this.sceneryMap.get(config.scenery_id) || (this.presets.sceneries ? this.presets.sceneries[0] : {});
      const pose = this.poseMap.get(config.pose_id) || (this.presets.poses ? this.presets.poses[0] : {});
      const angle = this.angleMap.get(config.camera_angle_id) || (this.presets.camera_angles ? this.presets.camera_angles[0] : {});
      const lighting = this.lightMap.get(config.lighting_id) || (this.presets.lightings ? this.presets.lightings[0] : {});
      const ar = this.arMap.get(config.aspect_ratio_id) || (this.presets.aspect_ratios ? this.presets.aspect_ratios[0] : {});

      const crefPath = this.resolveRefString(config);
      const selectedRef = this.refMap.get(config.image_ref_id) || null;

      // Handle Duo Pose & Lover Profile
      const isDuoPose = (config.pose_id && config.pose_id.startsWith('pose_duo_')) || (pose.prompt_text && pose.prompt_text.includes('{lover_desc}'));
      let loverProfileName = 'N/A (Bukan Pose Duo)';
      let posePrompt = pose.prompt_text || '';

      if (isDuoPose) {
        const loverItem = this.loverMap.get(config.lover_profile_id) || (this.presets.lover_archetypes ? this.presets.lover_archetypes[0] : {});
        let loverDesc = '';

        if (config.lover_profile_id === 'random' || !loverItem.prompt_text) {
          const slots = this.presets.lover_slots || {};
          const spine = getRandomItem(slots.spine) || 'tall, broad-shouldered build';
          const torso = getRandomItem(slots.torso) || 'weathered yet sturdy chest';
          const hair = getRandomItem(slots.hair) || 'salt-and-pepper cropped hair';
          const skin = getRandomItem(slots.skin_hands) || 'warm tan skin with veined, capable hands';
          const apparel = getRandomItem(slots.apparel) || 'dark casual linen shirt';
          loverDesc = `showing a mature older lover with a ${spine}, a ${torso}, ${hair}, ${skin}, wearing a ${apparel}`;
          loverProfileName = '🎲 Acak Penuh (Dynamic Random)';
        } else {
          loverDesc = loverItem.prompt_text;
          loverProfileName = loverItem.name || '';
        }

        if (posePrompt.includes('{lover_desc}')) {
          posePrompt = posePrompt.replace('{lover_desc}', loverDesc);
        } else {
          posePrompt = `${posePrompt} ${loverDesc}`;
        }
      }

      if (pose && pose.id === 'pose_master_reference_sheet_hero_angles') {
        const sheetOutfitLabel = formatSheetOutfitLabel(outfitName);
        posePrompt = `${posePrompt} Include a clean minimalist header title banner at the top of the sheet clearly displaying the exact outfit name text: "${sheetOutfitLabel}" in crisp legible sans-serif typography.`;
      }

      // Spatial Guard (Vehicle Poses vs Enclosed Indoor Sceneries)
      let spatialAdapted = false;
      let sceneTextMain = '';
      let sceneTextSdxl = '';

      if (config.spatial_guard && this.isVehiclePose(config.pose_id) && !this.isValidVehicleScenery(config.scenery_id)) {
        spatialAdapted = true;
        let locName = scenery.name || '';
        if (locName.includes('.')) locName = locName.split('.')[1];
        if (locName.includes('(')) locName = locName.split('(')[0];
        locName = locName.trim();

        sceneTextMain = `Parked outdoors in the open-air driveway, curbside pavement, and storefront parking area directly in front of ${locName}, with the exterior architectural facade, entrance, and ambient windows visible in the background. ${lighting.prompt_text || ''}`;
        sceneTextSdxl = `outdoors street pavement and parking driveway in front of ${locName}, exterior building facade backdrop, ${lighting.prompt_text || ''}`;
      } else {
        sceneTextMain = `${scenery.prompt_text || ''} ${lighting.prompt_text || ''}`;
        sceneTextSdxl = `${scenery.prompt_text || ''} ${lighting.prompt_text || ''}`;
      }

      const artStyleId = config.art_style_id || 'style_semi_realistic_ln';
      const selectedStyle = this.artStyleMap.get(artStyleId) || ((this.traits && this.traits.art_styles && this.traits.art_styles.length > 0) ? this.traits.art_styles[0] : {
        id: 'style_semi_realistic_ln',
        name: 'Semi-Realistic Anime Light Novel (Kanonik)',
        prompt_fragment: this.presets.art_style_master,
        extra: {
          sdxl: `official art, ${this.presets.art_style_concise}`,
          neg: ''
        }
      });

      return {
        outfitPrompt,
        outfitName,
        scenery,
        pose,
        posePrompt,
        isDuoPose,
        loverProfileName,
        angle,
        lighting,
        ar,
        crefPath,
        selectedRef,
        spatialAdapted,
        sceneTextMain,
        sceneTextSdxl,
        selectedStyle,
      };
    }

    generate(config) {
      const resolved = this._resolvePromptComponents(config);
      const {
        outfitPrompt,
        outfitName,
        scenery,
        pose,
        posePrompt,
        isDuoPose,
        loverProfileName,
        angle,
        lighting,
        ar,
        crefPath,
        selectedRef,
        spatialAdapted,
        sceneTextMain,
        sceneTextSdxl,
        selectedStyle,
      } = resolved;

      // 1. Base Art Style & Camera Framing
      const isMasterPoseSheet = Boolean(pose && pose.id === 'pose_master_reference_sheet_hero_angles');
      const antiTwistBlock = this.presets.turnaround_anti_twist_block || '';
      const stylePrompt = (selectedStyle.prompt_fragment || this.presets.art_style_master || '').trim().replace(/\.+$/, '');
      const header = isMasterPoseSheet
        ? `${stylePrompt}. Master character reference sheet layout (horizontal 16:9): one prominent dynamic full-body Hero Pose centerpiece alongside four strictly upright neutral full-body turnaround views ([1] Full Front View, [2] Three-Quarter 3/4 View, [3] Right Side Profile View facing viewer's RIGHT, and [4] Full 180-degree Back View) and an expression inset.`
        : `${stylePrompt}. ${angle.prompt_text || ''}`;

      // 2. Scene Environment & Lighting
      const sceneSection = `Scene & Setting: ${sceneTextMain}`;

      // 3. Character & Pose (with full 7-trait + hijab dynamic binding)
      const activeTraits = resolveActiveCharacterTraits(selectedRef, config.custom_character_traits, this.traits);
      const hijabActive = isHijabActive(selectedRef, config.custom_character_traits, config.custom_hair_trait, this.traits);
      const alunaPhysical = resolveAlunaPhysicalPrompt(
        selectedRef,
        config.custom_hair_trait || '',
        false,
        this.presets,
        config.custom_character_traits,
        this.traits
      );
      const characterSection = `Character & Pose: ${alunaPhysical} ${posePrompt}`;

      // 4. Attire & Optional Accessories
      let attireSection = `Attire: ${outfitPrompt}`;
      if (config.include_clan_regalia) {
        attireSection += ` Sacred Clan Regalia: ${this.presets.clan_regalia_accessories}`;
      }

      // 5. Familiar (Aki Bolang)
      let familiarSection = '';
      if (config.include_aki_bolang) {
        familiarSection = `Familiar Mentor: ${this.presets.familiar_aki_bolang}`;
      }

      // 6. Passive Lunar Ward layer
      let lunarSection = '';
      if (config.include_lunar_ward) {
        lunarSection = `Passive Lunar Ward: ${this.presets.lunar_ward_layer}`;
      }

      // 7. Custom details
      let customSection = '';
      if (config.custom_details && config.custom_details.trim()) {
        customSection = `Additional Details: ${config.custom_details.trim()}.`;
      }

      // Assemble sections
      const sections = [header, sceneSection, characterSection, attireSection];
      if (isMasterPoseSheet && antiTwistBlock) sections.push(antiTwistBlock);
      if (familiarSection) sections.push(familiarSection);
      if (lunarSection) sections.push(lunarSection);
      if (customSection) sections.push(customSection);

      const basePrompt = sections.join(' \n\n');

      // Engine-specific formatting
      const engineId = config.target_engine_id || 'midjourney';
      let fullPrompt = '';
      let negativePrompt = null;

      if (engineId === 'midjourney') {
        const params = [ar.prompt_text || '--ar 16:9', '--stylize 250'];
        if (crefPath) {
          params.push(`--cref ${crefPath}`);
          if (config.cw_weight && Number(config.cw_weight) !== 100) {
            params.push(`--cw ${config.cw_weight}`);
          }
        }
        fullPrompt = `${basePrompt} \n\n${params.join(' ')}`;
        negativePrompt = null;
      } else if (engineId === 'sdxl_flux') {
        const sdxlStyleStr = (selectedStyle.extra && selectedStyle.extra.sdxl) ? selectedStyle.extra.sdxl : `official art, ${this.presets.art_style_concise}`;
        const sdxlHeader = isMasterPoseSheet
          ? `masterpiece, best quality, ultra-detailed 8k, official character model sheet, ${sdxlStyleStr}. Master character reference sheet layout: one Hero Pose centerpiece plus four upright neutral turnaround views ([1] Front, [2] 3/4, [3] Right Side Profile facing RIGHT, [4] Back).`
          : `masterpiece, best quality, ultra-detailed 8k, ${sdxlStyleStr}. ${angle.prompt_text || ''}`;
        const sdxlScene = `Setting: ${sceneTextSdxl}`;
        const alunaPhysicalConcise = resolveAlunaPhysicalPrompt(
          selectedRef,
          config.custom_hair_trait || '',
          true,
          this.presets,
          config.custom_character_traits,
          this.traits
        );
        const sdxlCharacter = `Character: ${alunaPhysicalConcise} ${posePrompt}`;
        let sdxlAttire = `Attire: ${outfitPrompt}`;
        if (config.include_clan_regalia) {
          sdxlAttire += ` ${this.presets.clan_regalia_concise}`;
        }

        const sdxlSections = [sdxlHeader, sdxlScene, sdxlCharacter, sdxlAttire];
        if (isMasterPoseSheet && antiTwistBlock) sdxlSections.push(antiTwistBlock);
        if (config.include_aki_bolang) sdxlSections.push(`Familiar: ${this.presets.familiar_bolang_concise}`);
        if (config.include_lunar_ward) sdxlSections.push(`Lunar Ward: ${this.presets.lunar_ward_concise}`);
        if (config.custom_details && config.custom_details.trim()) {
          sdxlSections.push(`Details: ${config.custom_details.trim()}.`);
        }

        fullPrompt = sdxlSections.join(' \n\n');
        if (isDuoPose) {
          negativePrompt = `${this.presets.negative_prompt_default}, pregnant Aluna, chubby Aluna, hunched woman, wrinkled woman, wrinkled skin on Aluna, age spots on female subject, visible man face, man face reveal, extra arms, extra hands, fused fingers, three hands, extra legs, fused legs, mutated limbs`;
        } else {
          negativePrompt = this.presets.negative_prompt_default;
        }

        // Aturan Bisnis Hijab (SDXL/Flux): cegah rambut, poni, atau leher terbuka muncul saat hijab aktif.
        if (hijabActive) {
          negativePrompt = `${negativePrompt}, ${HIJAB_NEGATIVE_TOKENS}`;
        }

        const negStyleExtra = (selectedStyle.extra && selectedStyle.extra.neg) ? selectedStyle.extra.neg.trim() : '';
        if (negStyleExtra) {
          negativePrompt = `${negativePrompt}, ${negStyleExtra}`;
        }
      } else {
        // Natural Language API (DALL-E 3 / Imagen / Gemini / ChatGPT)
        const arRatio = config.aspect_ratio_id || '16:9';
        const styleId = selectedStyle.id || '';
        let styleIntro = '';
        if (styleId.startsWith('style_ff7_remake') || styleId.includes('3d')) {
          styleIntro = '3D CGI cinematic character render';
        } else if (styleId === 'style_photorealistic' || styleId === 'style_cinematic_film') {
          styleIntro = 'photographic character portrait';
        } else if (styleId === 'style_soft_watercolor' || styleId === 'style_renaissance_oil') {
          styleIntro = 'fine-art illustration';
        } else if (styleId === 'style_seinen_manga_ink') {
          styleIntro = 'high-contrast Japanese manga ink illustration';
        } else if (styleId === 'style_kawaii_chibi') {
          styleIntro = 'adorable kawaii chibi character illustration';
        } else {
          styleIntro = 'illustration in semi-realistic anime light novel style';
        }

        fullPrompt = `An ultra-detailed ${styleIntro} with an aspect ratio of ${arRatio}. \n\n${basePrompt}`;
        if (crefPath) {
          if (hijabActive) {
            fullPrompt += ` Maintain strict visual identity and facial consistency with reference image: ${crefPath}, while faithfully keeping the specified modest hijab headwear concealing all hair, ears, and neck.`;
          } else if (activeTraits) {
            fullPrompt += ` Maintain strict visual identity and facial consistency with reference image: ${crefPath}, while faithfully applying the specified custom hairstyle, facial details, eyes, complexion, and expression.`;
          } else {
            fullPrompt += ` Maintain strict visual identity, hairstyle, and facial consistency with reference image: ${crefPath}.`;
          }
        }
        negativePrompt = null;
      }

      const metadata = {
        aspect_ratio: ar.name || '',
        art_style: selectedStyle.name || '',
        character_profile: activeTraits ? activeTraits.summary : 'Kanon Aluna (Default)',
        is_hijab: hijabActive ? 'Ya (Hijab Aktif)' : 'Tidak',
        image_reference: crefPath ? crefPath : 'None',
        cw_weight: String(config.cw_weight || 80),
        outfit: outfitName,
        scenery: scenery.name || '',
        pose: pose.name || '',
        lover_profile: loverProfileName,
        camera_angle: angle.name || '',
        lighting: lighting.name || '',
        engine: engineId,
        aki_bolang: config.include_aki_bolang ? 'Ya (Aktif)' : 'Tidak',
        clan_regalia: config.include_clan_regalia ? 'Ya (Lengkap)' : 'Tidak',
        lunar_ward: config.include_lunar_ward ? 'Ya (Aktif)' : 'Tidak',
        spatial_guard: spatialAdapted ? 'Aktif (Latar diadaptasi ke parkir luar)' : 'Normal (Preset)',
        custom_details: config.custom_details && config.custom_details.trim() ? config.custom_details.trim() : '-',
      };

      return {
        fullPrompt,
        negativePrompt,
        metadata,
      };
    }

    generateBulk(vibeId, count, baseConfig, locks) {
      const vibes = this.presets.thematic_vibes || {};
      const vibe = vibes[vibeId] || vibes['vibe_retail'] || {
        outfits: ['uniform_bumimart'],
        sceneries: ['bumimart_pos1'],
        poses: ['pose_sop_greeting'],
        camera_angles: ['medium_shot'],
        lightings: ['morning_sunbeams']
      };

      const requestedCount = Math.max(1, Math.min(count || 5, 30));
      const base = baseConfig || {};
      const l = locks || {};

      const poolOutfits = l.lock_outfit ? [l.locked_outfit_id || 'uniform_bumimart'] : vibe.outfits;
      const poolSceneries = l.lock_scenery ? [l.locked_scenery_id || 'bumimart_pos1'] : vibe.sceneries;
      const poolPoses = l.lock_pose ? [l.locked_pose_id || 'pose_sop_greeting'] : vibe.poses;
      const poolAngles = l.lock_camera_angle ? [l.locked_camera_angle_id || 'medium_shot'] : vibe.camera_angles;
      const poolLightings = l.lock_lighting ? [l.locked_lighting_id || 'morning_sunbeams'] : vibe.lightings;

      const maxCombos = Math.max(1, new Set(poolOutfits).size) *
        Math.max(1, new Set(poolSceneries).size) *
        Math.max(1, new Set(poolPoses).size) *
        Math.max(1, new Set(poolAngles).size) *
        Math.max(1, new Set(poolLightings).size);

      const targetCount = Math.min(requestedCount, maxCombos);
      const results = [];
      const seenCombos = new Set();
      const maxAttempts = targetCount * 60;
      let attempts = 0;

      while (results.length < targetCount && attempts < maxAttempts) {
        attempts++;
        const outfitId = l.lock_outfit ? (l.locked_outfit_id || 'uniform_bumimart') : getRandomItem(poolOutfits);
        const poseId = l.lock_pose ? (l.locked_pose_id || 'pose_sop_greeting') : getRandomItem(poolPoses);
        const sceneryId = l.lock_scenery ? (l.locked_scenery_id || 'bumimart_pos1') : getRandomItem(poolSceneries);
        const angleId = l.lock_camera_angle ? (l.locked_camera_angle_id || 'medium_shot') : getRandomItem(poolAngles);
        const lightingId = l.lock_lighting ? (l.locked_lighting_id || 'morning_sunbeams') : getRandomItem(poolLightings);

        const bulkArtStyleId = (l.lock_art_style && l.locked_art_style_id) ? l.locked_art_style_id : (base.art_style_id || 'style_semi_realistic_ln');
        const comboKey = `${outfitId}|${sceneryId}|${poseId}|${angleId}|${lightingId}|${bulkArtStyleId}`;
        if (seenCombos.has(comboKey)) continue;
        seenCombos.add(comboKey);

        const cfg = Object.assign({}, base, {
          art_style_id: bulkArtStyleId,
          outfit_id: outfitId,
          custom_attire_prompt: (l.lock_outfit && l.locked_custom_prompt) ? l.locked_custom_prompt : '',
          custom_attire_name: (l.lock_outfit && l.locked_custom_name) ? l.locked_custom_name : '',
          scenery_id: sceneryId,
          pose_id: poseId,
          camera_angle_id: angleId,
          lighting_id: lightingId,
        });

        const gen = this.generate(cfg);
        results.push({
          fullPrompt: gen.fullPrompt,
          negativePrompt: gen.negativePrompt,
          metadata: gen.metadata,
          config: cfg,
        });
      }

      return results;
    }

    generateOutfitMatrix(poseId, sceneryId, angleId, lightingId, baseConfig, categoryId) {
      let outfits = this.presets.outfits || [];
      if (categoryId && categoryId !== 'all') {
        if (categoryId === 'modest_hijab') {
          outfits = outfits.filter(o => o.category === 'modest_hijab' || o.modest_compatible === true);
        } else if (categoryId === 'backless_openback') {
          outfits = outfits.filter(o => o.category === 'backless_openback' || o.backless_openback === true);
        } else {
          outfits = outfits.filter(o => o.category === categoryId);
        }
      }

      const results = [];
      const base = baseConfig || {};

      for (const outfitItem of outfits) {
        const cfg = Object.assign({}, base, {
          art_style_id: base.art_style_id || 'style_semi_realistic_ln',
          outfit_id: outfitItem.id,
          custom_attire_prompt: '',
          custom_attire_name: '',
          scenery_id: sceneryId,
          pose_id: poseId,
          camera_angle_id: angleId || 'medium_shot',
          lighting_id: lightingId || 'morning_sunbeams',
        });

        const gen = this.generate(cfg);
        results.push({
          fullPrompt: gen.fullPrompt,
          negativePrompt: gen.negativePrompt,
          metadata: gen.metadata,
          config: cfg,
          outfitItem: outfitItem,
        });
      }

      return results;
    }

    renderPiece(piece, colorId) {
      if (!piece) return { prompt: '', name: '' };
      if (!piece.color_palette || !piece.color_template) {
        return { prompt: piece.prompt_fragment || '', name: piece.name || '' };
      }
      const palette = (this.wardrobe.color_palettes || {})[piece.color_palette] || [];
      const activeColorId = colorId || piece.default_color_id;
      const colorOpt = palette.find(c => c.id === activeColorId) || palette[0];
      if (!colorOpt) {
        return { prompt: piece.prompt_fragment || '', name: piece.name || '' };
      }
      const renderedPrompt = piece.color_template.replace('{color}', colorOpt.en_color);
      const renderedName = piece.id_name_template
        ? piece.id_name_template.replace('{color_id}', colorOpt.id_color)
        : `${piece.name} (${colorOpt.id_color})`;
      return { prompt: renderedPrompt, name: renderedName };
    }

    synthesizeModularAttire(slots, innerVisibility) {
      const innerTop = this.innerTopMap.get(slots.inner_top) || null;
      const innerBottom = this.innerBottomMap.get(slots.inner_bottom) || null;
      const outerTop = this.outerTopMap.get(slots.outer_top) || null;
      const outerBottom = this.outerBottomMap.get(slots.outer_bottom) || null;
      const layerAcc = this.layerAccMap.get(slots.layer_accessory) || null;
      const footwear = this.footwearMap.get(slots.footwear) || null;

      const colors = slots.slot_colors || {};
      const itR = this.renderPiece(innerTop, colors.inner_top);
      const ibR = this.renderPiece(innerBottom, colors.inner_bottom);
      const otR = this.renderPiece(outerTop, colors.outer_top);
      const obR = this.renderPiece(outerBottom, colors.outer_bottom);
      const laR = this.renderPiece(layerAcc, colors.layer_accessory);
      const fwR = this.renderPiece(footwear, colors.footwear);

      const vis = innerVisibility || 'hidden';
      const enParts = [];
      const idParts = [];

      const isOnePiece = outerTop ? outerTop.is_one_piece : false;

      // 1. Outerwear Vest / Jacket / Robe / Kimono
      if (layerAcc && layerAcc.id !== 'layer_none') {
        const isUpperLayer = ['vest', 'jacket', 'bolero', 'cardigan', 'robe', 'kimono'].some(k => layerAcc.id.includes(k));
        if (isUpperLayer) {
          enParts.push(laR.prompt);
          idParts.push(`Layer: ${laR.name}`);
        }
      }

      // 2. Outer Top or Standalone Inner Top
      if (outerTop && outerTop.id !== 'outer_top_none') {
        let topText = otR.prompt;
        if (innerTop && innerTop.id !== 'inner_top_none') {
          if (vis === 'subtle') {
            topText += `, with a subtle glimpse of ${itR.prompt} beneath`;
          } else if (vis === 'exposed') {
            topText += `, layered revealingly over ${itR.prompt}`;
          }
        }
        enParts.push(topText);
        idParts.push(`Atasan: ${otR.name}`);
        if (innerTop && innerTop.id !== 'inner_top_none' && vis !== 'hidden') {
          idParts.push(`Dalaman Atas (${vis}): ${itR.name}`);
        }
      } else if (innerTop && innerTop.id !== 'inner_top_none') {
        enParts.push(`wearing ${itR.prompt}`);
        idParts.push(`Atasan (Innerwear Standalone): ${itR.name}`);
      }

      // 3. Outer Bottom or Standalone Inner Bottom
      if (!isOnePiece) {
        if (outerBottom && outerBottom.id !== 'outer_bottom_none') {
          enParts.push(`paired with ${obR.prompt}`);
          idParts.push(`Bawahan: ${obR.name}`);
          if (innerBottom && innerBottom.id !== 'inner_bottom_none' && (vis === 'subtle' || vis === 'exposed')) {
            idParts.push(`Dalaman Bawah: ${ibR.name}`);
          }
        } else if (innerBottom && innerBottom.id !== 'inner_bottom_none') {
          enParts.push(`paired with ${ibR.prompt}`);
          idParts.push(`Bawahan (Innerwear Standalone): ${ibR.name}`);
        }
      } else {
        idParts.push('Bawahan: [Menyatu dalam Gaun Terusan]');
      }

      // 4. Waist & Hip Layering
      if (layerAcc && layerAcc.id !== 'layer_none') {
        const isWaistLayer = ['tied', 'apron', 'sarong', 'stagen', 'belt'].some(k => layerAcc.id.includes(k));
        if (isWaistLayer) {
          enParts.push(`accentuated by ${laR.prompt}`);
          if (!idParts.some(p => p.startsWith('Layer:'))) {
            idParts.push(`Layer Pinggang: ${laR.name}`);
          }
        }
      }

      // 5. Footwear
      if (footwear && footwear.id !== 'footwear_barefoot' && footwear.prompt_fragment) {
        enParts.push(`completing the ensemble with ${fwR.prompt}`);
        idParts.push(`Alas Kaki: ${fwR.name}`);
      } else if (footwear && footwear.id === 'footwear_barefoot') {
        enParts.push(fwR.prompt);
        idParts.push(`Alas Kaki: ${fwR.name}`);
      }

      const enPrompt = enParts.join('; ').trim() + (enParts.length ? '.' : '');
      const idSummary = idParts.join('\n');

      return {
        promptText: enPrompt,
        summaryText: idSummary,
      };
    }

    _getEffectiveRegaliaFlags(traitsConfig) {
      // Aturan Bisnis Pusaka Klan Per-Item:
      // Jika master toggle include_clan_regalia === false, keempat pusaka otomatis nonaktif.
      // Jika true (default), masing-masing item dapat dikontrol secara independen.
      const t = traitsConfig || {};
      if (t.include_clan_regalia === false) {
        return {
          acacia_hairpin: false,
          tridatu: false,
          silver_ring: false,
          silent_anklet: false,
        };
      }
      return {
        acacia_hairpin: t.include_acacia_hairpin !== false,
        tridatu: t.include_tridatu !== false,
        silver_ring: t.include_silver_ring !== false,
        silent_anklet: t.include_silent_anklet !== false,
      };
    }

    _resolveHairstyleFragment(hair, includeAcaciaHairpin) {
      if (!hair) return '';
      if (includeAcaciaHairpin) return hair.prompt_fragment || '';
      if (hair.extra && hair.extra.no_regalia) return hair.extra.no_regalia;
      return hair.prompt_fragment || '';
    }

    _sanitizeBackFramingForRegalia(framing, includeAcaciaHairpin) {
      if (includeAcaciaHairpin) return String(framing || '');
      return String(framing || '')
        .replace('back hair styling/hairpin placement', 'back hair styling and clean natural contour')
        .replace('hairpin or braid detail', 'clean back hair contours or braid detail');
    }

    _buildRegaliaDetailsString(flags, includeAnklet = true) {
      const items = [];
      if (flags.tridatu) items.push('hand-braided red-white-black Tridatu cord bracelet on left wrist');
      if (flags.silver_ring) items.push('minimalist plain 925 sterling silver band ring on slender left pinky finger');
      if (includeAnklet && flags.silent_anklet) items.push('whisper-thin silver chain with a tiny kemuning leaf charm on right ankle');
      return items.length ? `Regalia & Details: ${items.join(', ')}.` : '';
    }

    buildCharacterExplorationPrompt(traitsConfig) {
      const t = traitsConfig || {};
      const hairstyle = (this.traits.hairstyles || []).find(x => x.id === t.hairstyle_id);
      const hairColor = (this.traits.hair_colors || []).find(x => x.id === t.hair_color_id);
      const expression = (this.traits.expressions || []).find(x => x.id === t.expression_id);
      const complexion = (this.traits.skin_complexions || []).find(x => x.id === t.skin_complexion_id);
      const faceShape = (this.traits.face_shapes || []).find(x => x.id === t.face_shape_id);
      const eyeType = (this.traits.eye_types || []).find(x => x.id === t.eye_type_id);
      const facialDetail = (this.traits.facial_details || []).find(x => x.id === t.facial_detail_id);
      const shotType = (this.traits.shot_types || []).find(x => x.id === t.shot_type_id);
      const neutralAttire = (this.traits.neutral_attires || []).find(x => x.id === t.neutral_attire_id);

      const parts = [];

      // Shot type & master style
      const defaultShot = (this.traits.shot_types && this.traits.shot_types[0]) ? this.traits.shot_types[0].prompt_fragment : 'horizontal wide composition displaying 4 full-body views in consistent proportions: Front View, Three-Quarter (3/4) View, Side Profile View, and Back View of the same character on a clean neutral studio backdrop';
      let shotText = shotType ? shotType.prompt_fragment : defaultShot;
      if (shotType && shotType.id === 'shot_pose_master_reference_sheet') {
        const sheetAttireLabel = formatSheetOutfitLabel(neutralAttire ? neutralAttire.name : '');
        shotText = `${shotText}, featuring a clean minimalist header title banner at the top of the sheet clearly displaying the exact outfit name text: "${sheetAttireLabel}" in crisp legible sans-serif typography`;
      }
      const artStyle = (this.traits.art_styles || []).find(x => x.id === t.art_style_id);
      const styleText = artStyle ? artStyle.prompt_fragment : this.presets.art_style_master;
      parts.push(`${shotText}, ${styleText}`);

      // Locked canonical demographics
      parts.push(`depicting a 23-year-old Sundanese young woman with graceful Sundanese facial features`);

      // Face shape & complexion
      const defaultFace = (this.traits.face_shapes && this.traits.face_shapes[0]) ? this.traits.face_shapes[0].prompt_fragment : 'charming delicate oval face contour with soft feminine jawline';
      const defaultComp = (this.traits.skin_complexions && this.traits.skin_complexions[0]) ? this.traits.skin_complexions[0].prompt_fragment : 'flawless radiant porcelain-bright fair skin (kulit putih cerah berseri)';
      const faceText = faceShape ? faceShape.prompt_fragment : defaultFace;
      const compText = complexion ? complexion.prompt_fragment : defaultComp;
      parts.push(`${faceText}, ${compText}`);

      // Eyes & expression
      const defaultEye = (this.traits.eye_types && this.traits.eye_types[0]) ? this.traits.eye_types[0].prompt_fragment : 'warm walnut-brown almond eyes with a gentle, intelligent, and welcoming gaze';
      const defaultExpr = (this.traits.expressions && this.traits.expressions[0]) ? this.traits.expressions[0].prompt_fragment : 'an authentic welcoming two-finger symmetric retail smile radiating genuine hospitality, natural rosy lips';
      const eyeText = eyeType ? eyeType.prompt_fragment : defaultEye;
      const exprText = expression ? expression.prompt_fragment : defaultExpr;
      parts.push(`${eyeText}, ${exprText}`);

      // Facial details
      if (facialDetail && facialDetail.prompt_fragment) {
        parts.push(facialDetail.prompt_fragment);
      } else if (this.traits.facial_details && this.traits.facial_details[0]) {
        parts.push(this.traits.facial_details[0].prompt_fragment);
      }

      // Hair / Hijab (respecting per-item Acacia Hairpin / Brooch toggle)
      const regaliaFlags = this._getEffectiveRegaliaFlags(t);
      const isHijab = hairstyle && hairstyle.extra && hairstyle.extra.is_hijab;
      const colorText = hairColor ? hairColor.prompt_fragment : (this.traits.hair_colors && this.traits.hair_colors[0] ? this.traits.hair_colors[0].prompt_fragment : 'glossy raven-black');
      const fallbackHair = (this.traits.hairstyles && this.traits.hairstyles[0]) || null;
      const resolvedHairObj = hairstyle || fallbackHair;
      const hairStyleText = resolvedHairObj
        ? this._resolveHairstyleFragment(resolvedHairObj, regaliaFlags.acacia_hairpin)
        : 'hair styled in an elegant high barista bun';
      let hairOrHijabPrompt = '';
      if (isHijab) {
        hairOrHijabPrompt = `Headwear & Hijab: ${hairStyleText}, with hair, ears, and neck completely concealed underneath`;
      } else {
        hairOrHijabPrompt = `Hair: ${colorText} ${hairStyleText}`;
      }
      parts.push(hairOrHijabPrompt);

      // Neutral attire
      if (neutralAttire && neutralAttire.prompt_fragment) {
        parts.push(`Attire: ${neutralAttire.prompt_fragment}`);
      } else if (this.traits.neutral_attires && this.traits.neutral_attires[0]) {
        parts.push(`Attire: ${this.traits.neutral_attires[0].prompt_fragment}`);
      }

      // Strict Anatomical Alignment (Anti-Twist Protocol V3) for Turnaround & Pose Master Sheet
      if (
        shotType &&
        (shotType.id === 'shot_pose_master_reference_sheet' || shotType.id === 'shot_turnaround_4views') &&
        this.presets.turnaround_anti_twist_block
      ) {
        parts.push(this.presets.turnaround_anti_twist_block);
      }

      // Regalia (per-item)
      if (regaliaFlags.acacia_hairpin && !isHijab && this.presets.clan_regalia_accessories) {
        parts.push(`Sacred Hairpin: 15cm carved rustic dark acacia wulung wooden hairpin (Pasak Pangeker Mana limiter)`);
      }
      const regaliaItems = [];
      if (regaliaFlags.tridatu) regaliaItems.push('hand-braided red-white-black Tridatu cord bracelet on left wrist');
      if (regaliaFlags.silver_ring) regaliaItems.push('minimalist plain 925 sterling silver band ring on left pinky finger');
      if (regaliaFlags.silent_anklet) regaliaItems.push('subtle silver kemuning leaf charm anklet on right ankle');
      if (regaliaItems.length) {
        parts.push(`Sacred Clan Regalia: ${regaliaItems.join(', ')}`);
      }

      // Lighting & backdrop
      parts.push(`soft neutral studio portrait lighting with clean warm highlights, plain studio backdrop`);

      const traitsPayload = resolveActiveCharacterTraits(null, {
        hairstyle_id: hairstyle ? hairstyle.id : '',
        hairstyle_name: hairstyle ? hairstyle.name : '',
        hairstyle_prompt: hairStyleText,
        is_hijab: Boolean(isHijab),
        hair_color_id: hairColor ? hairColor.id : '',
        hair_color_name: hairColor ? hairColor.name : '',
        hair_color_prompt: colorText,
        face_shape_id: faceShape ? faceShape.id : '',
        face_shape_name: faceShape ? faceShape.name : '',
        face_shape_prompt: faceText,
        complexion_id: complexion ? complexion.id : '',
        complexion_name: complexion ? complexion.name : '',
        complexion_prompt: compText,
        eye_type_id: eyeType ? eyeType.id : '',
        eye_type_name: eyeType ? eyeType.name : '',
        eye_type_prompt: eyeText,
        facial_detail_id: facialDetail ? facialDetail.id : '',
        facial_detail_name: facialDetail ? facialDetail.name : '',
        facial_detail_prompt: (facialDetail && facialDetail.prompt_fragment) || (this.traits.facial_details && this.traits.facial_details[0] ? this.traits.facial_details[0].prompt_fragment : ''),
        expression_id: expression ? expression.id : '',
        expression_name: expression ? expression.name : '',
        expression_prompt: exprText,
      }, this.traits);
      if (traitsPayload) {
        traitsPayload.art_style_id = artStyle ? artStyle.id : (t.art_style_id || 'style_semi_realistic_ln');
        traitsPayload.art_style_name = artStyle ? artStyle.name : '';
      }

      return {
        promptText: parts.join(', '),
        hairstylePrompt: isHijab ? hairStyleText : (hairstyle ? `${colorText} ${hairStyleText}` : ''),
        traitsPayload,
        isHijab: Boolean(isHijab),
        artStyleId: artStyle ? artStyle.id : (t.art_style_id || 'style_semi_realistic_ln'),
      };
    }

    _buildAngleAwareCharacterBlock(traitsConfig, angleVisibility, concise) {
      // Aturan Bisnis Angle-Aware Traits:
      // - Pada sudut `back` (180° tampak belakang), blok mata & ekspresi frontal ditiadakan agar kepala tidak terpelintir.
      // - Pada sudut `side_profile`, mata & ekspresi dibingkai khusus tampak samping 90°.
      // - Saat hijab aktif, warna rambut diabaikan penuh dan pada tampak belakang ditegaskan lipatan belakang hijab menutup penuh.
      const t = traitsConfig || {};
      const hair = _findTraitById(this.traits.hairstyles, t.hairstyle_id) || {};
      const color = _findTraitById(this.traits.hair_colors, t.hair_color_id) || {};
      const face = _findTraitById(this.traits.face_shapes, t.face_shape_id) || {};
      const skin = _findTraitById(this.traits.skin_complexions, t.skin_complexion_id || t.complexion_id) || {};
      const eyes = _findTraitById(this.traits.eye_types, t.eye_type_id) || {};
      const detail = _findTraitById(this.traits.facial_details, t.facial_detail_id) || {};
      const expr = _findTraitById(this.traits.expressions, t.expression_id) || {};
      const hijab = Boolean(hair.extra && hair.extra.is_hijab);
      const regaliaFlags = this._getEffectiveRegaliaFlags(t);
      const includePin = regaliaFlags.acacia_hairpin;
      let hairFrag = this._resolveHairstyleFragment(hair, includePin);

      const lockedDemo = this.traits.locked_demographics || '23-year-old Sundanese-Indonesian woman named Aluna Arundati Buana (Teh Luna), mojang Priangan';
      const lockedFigure = this.traits.locked_figure_proportions || '162 cm / 50 kg, slender graceful natural hourglass figure with a flattering tapered waistline, poised posture';
      const lockedConcise = this.traits.locked_figure_concise || '23-year-old Sundanese woman Aluna Arundati Buana (Teh Luna), 162cm/50kg, slender natural hourglass figure';
      const baseId = concise ? lockedConcise : `${lockedDemo}, ${lockedFigure}`;

      let hairDesc = '';
      if (hijab) {
        hairDesc = angleVisibility === 'back'
          ? `Headwear & Hijab (Rear View): ${hairFrag}, viewed from behind with smooth modest fabric drapes completely concealing the back of her head, hair, ears, and nape`
          : `Headwear & Hijab: ${hairFrag}, with hair, ears, and neck completely concealed underneath`;
      } else {
        if (includePin && angleVisibility === 'back' && hair.id === 'hair_unbound_prana_flow') {
          // Pada tampak belakang 180°, sesuaikan detail tangan agar posisi tetap alami dilihat dari belakang.
          hairFrag = hairFrag.replace(
            'holding the dark acacia wulung hairpin in her right hand',
            'with the carved dark acacia wulung hairpin held naturally in her right hand resting slightly at her side'
          );
        }
        const rearTail = includePin
          ? 'clearly displaying the back styling, hair texture, and hairpin/braid structure from behind'
          : 'clearly displaying the clean back hair styling, natural hair texture, and uncluttered silhouette from behind';
        hairDesc = angleVisibility === 'back'
          ? `Hair (Rear View): ${color.prompt_fragment || ''} ${hairFrag}, ${rearTail}`
          : `Hair: ${color.prompt_fragment || ''} ${hairFrag}`;
      }

      if (angleVisibility === 'back') {
        return {
          text: `Character: ${baseId}. Skin & Complexion: ${skin.prompt_fragment || ''}. Rear View Orientation: facing strictly away from camera, face not visible. ${hairDesc}.`,
          isHijab: hijab,
        };
      }
      if (angleVisibility === 'side_profile') {
        return {
          text: `Character: ${baseId}. Skin & Complexion: ${skin.prompt_fragment || ''}. Facial Profile: ${face.prompt_fragment || ''}, ${detail.prompt_fragment || ''}, seen in strict 90-degree side profile facing strictly to the right. Eyes & Expression (Profile): ${eyes.prompt_fragment || ''}; ${expr.prompt_fragment || ''}, viewed strictly from the side facing right without turning toward camera. Body Alignment Lock (Anti-Twist): entire body from head, nose, chest, waist, and hips down to knees and toes strictly facing the exact same rightward direction in one unified plane, zero torso twist, zero reversed pelvis or legs. ${hairDesc}.`,
          isHijab: hijab,
        };
      }
      if (angleVisibility === 'back_three_quarter') {
        return {
          text: `Character: ${baseId}. Skin & Complexion: ${skin.prompt_fragment || ''}. Over-the-Shoulder View: viewed from a rear three-quarter angle glancing gently over her shoulder, showing partial cheek contour (${face.prompt_fragment || ''}), subtle side glimpse of ${eyes.prompt_fragment || ''}, and ${expr.prompt_fragment || ''}. ${hairDesc}.`,
          isHijab: hijab,
        };
      }
      return {
        text: `Character: ${baseId}. Skin & Complexion: ${skin.prompt_fragment || ''}. Facial Structure & Features: ${face.prompt_fragment || ''}, ${detail.prompt_fragment || ''}. Eyes & Gaze: ${eyes.prompt_fragment || ''}. Expression & Mouth: ${expr.prompt_fragment || ''}. ${hairDesc}.`,
        isHijab: hijab,
      };
    }

    buildCharacterMultishotPack(traitsConfig, packConfig) {
      // Aturan Bisnis Anchor Gate, Chroma-Key #00FF00 & Zero-Text:
      // 1. Shot #01 (01_closeup_front.png) adalah Master Face Anchor dan selalu terbuka.
      // 2. Shot #02-#20 terkunci sampai pengguna mengonfirmasi / mengisi path gambar Close-Up #01.
      // 3. Semua 20 shot memakai latar solid #00FF00 chroma-key green screen tanpa teks/nametag sama sekali.
      const t = traitsConfig || {};
      const p = Object.assign({
        include_closeup: true,
        include_halfbody: true,
        include_fullbody: true,
        include_hero: true,
        include_prop: true,
        prop_id: 'prop_iced_latte_cup',
        custom_prop_text: '',
        anchor_ref_path: '',
        anchor_confirmed: false,
        target_engine_id: 'google_flow',
        cw_weight: 80,
      }, packConfig || {});

      const anchorPathTrimmed = String(p.anchor_ref_path || '').trim();
      const anchorUnlocked = Boolean(p.anchor_confirmed || anchorPathTrimmed);
      const effectiveAnchor = anchorPathTrimmed || '01_closeup_front.png';
      const bodyAnchorFile = '09_fullbody_front.png';

      const artStyle = _findTraitById(this.traits.art_styles, t.art_style_id) || { name: 'Semi-Realistic', prompt_fragment: this.presets.art_style_master || '', extra: {} };
      const attire = _findTraitById(this.traits.neutral_attires, t.neutral_attire_id) || { name: 'Neutral Attire', prompt_fragment: '' };
      const engine = String(p.target_engine_id || 'google_flow').toLowerCase();

      const customPropTxt = String(p.custom_prop_text || '').trim();
      let propFrag = '';
      let propLabel = '';
      if (customPropTxt) {
        propFrag = /^holding\s+/i.test(customPropTxt) ? customPropTxt : `holding ${customPropTxt} naturally with accurate five-finger grip`;
        propLabel = `Kustom: ${customPropTxt}`;
      } else {
        const propPreset = _findTraitById(this.traits.pack_prop_presets, p.prop_id) || { name: 'Iced Latte Cup', prompt_fragment: 'holding an iced latte cup naturally with accurate five-finger grip' };
        propFrag = propPreset.prompt_fragment || '';
        propLabel = propPreset.name || '';
      }

      const singlePosGuard = this.traits.single_frame_positive_guard || 'Single standalone image of one solo person only, centered full-frame composition, no split screen, no multi-angle grid, no turnaround sheet, no collage, no duplicate character. Strictly NO text anywhere in the image: no letters, no words, no labels, no titles, no banners, no captions, no typography, no logos, no watermarks, no signatures, no numbers, and no written name tags.';
      const singleNegGuard = this.traits.single_frame_negative_guard || 'multiple views, split screen, collage, grid, turnaround sheet, character sheet, multiple people, duplicate character, inset panel, text, text overlay, letters, words, typography, title, header, banner, label, caption, subtitle, logo, watermark, signature, name tag, writing, numbers, UI, gradient background, textured background, studio furniture, room interior, patterned backdrop, green color spill';
      const chromaBackdrop = this.traits.chroma_green_backdrop || 'Backdrop & Lighting: Solid uniform flat pure chroma-key green screen background (#00FF00, pure RGB 0,255,0 green) seamlessly covering the entire background and ground plane with zero gradients, zero textures, zero furniture, and zero background clutter. Clean neutral even studio key lighting on the subject with crisp edge separation and strictly zero green color spill onto skin, hair, hijab, or attire. Strictly no text, no letters, no logos, no captions, and no watermarks anywhere in the image.';

      // Aturan Bisnis Zero-Text: nametag bertuliskan 'ALUNA' tidak disertakan di Multi-Shot Asset Pack.
      const regaliaFlags = this._getEffectiveRegaliaFlags(t);
      const noHairpinNeg = this.traits.no_hairpin_negative_tokens || 'wooden hairpin, hairpin, hair stick, kanzashi, hair ornament, hair brooch';
      const regaliaStr = this._buildRegaliaDetailsString(regaliaFlags, true);

      const catalog = Array.isArray(this.traits.pack_shot_catalog) ? this.traits.pack_shot_catalog : [];
      const selectedSpecs = catalog.filter(spec => {
        if (spec.is_master_anchor) return true;
        if (spec.group === 'closeup') return Boolean(p.include_closeup);
        if (spec.group === 'halfbody') return Boolean(p.include_halfbody);
        if (spec.group === 'fullbody') return Boolean(p.include_fullbody);
        if (spec.group === 'hero') return Boolean(p.include_hero);
        if (spec.group === 'prop') return Boolean(p.include_prop);
        return false;
      });

      const items = selectedSpecs.map(spec => {
        const isLocked = !spec.is_master_anchor && !anchorUnlocked;
        const useDualBodyRef = !spec.is_master_anchor && Boolean(spec.needs_body_anchor) && Boolean(p.include_fullbody);
        const refFiles = spec.is_master_anchor ? [] : (useDualBodyRef ? [effectiveAnchor, bodyAnchorFile] : [effectiveAnchor]);

        const framing = this._sanitizeBackFramingForRegalia(
          String(spec.framing_prompt || '').replace('{prop_desc}', propFrag),
          regaliaFlags.acacia_hairpin
        );
        const charInfo = this._buildAngleAwareCharacterBlock(t, spec.angle_visibility, engine === 'sdxl_flux');
        const charBlock = charInfo.text;
        const hijabFlag = charInfo.isHijab;

        const attireBlock = spec.group === 'closeup'
          ? `Upper Attire & Collar: ${attire.prompt_fragment} (only collar and upper shoulders visible in close-up framing).`
          : `Attire: ${attire.prompt_fragment}.`;

        let refInstr = '';
        let fullPrompt = '';
        let negPrompt = null;

        if (engine === 'google_flow') {
          let refPrefix = '';
          if (spec.is_master_anchor) {
            refInstr = "Google Flow — TAHAP 1 (WAJIB): Jangan lampirkan gambar referensi dulu. Generate gambar Close-Up Depan ini pertama kali, lalu simpan sebagai '01_closeup_front.png' untuk dilampirkan sebagai Ingredient Image 1 (Master Face Anchor) pada seluruh shot berikutnya.";
          } else if (useDualBodyRef) {
            refInstr = `Google Flow Ingredients — Lampirkan 2 Referensi: Image 1 = ${effectiveAnchor} (Master Close-Up Face Anchor) + Image 2 = ${bodyAnchorFile} (Full-Body & Outfit Anchor).`;
            if (spec.angle_visibility === 'back') {
              refPrefix = `Using the exact same Sundanese woman from Reference Image 1 (${effectiveAnchor}) and wearing the exact same outfit and proportions from Reference Image 2 (${bodyAnchorFile}), maintain strict continuity of her hair/hijab styling, garment tailoring, and footwear viewed strictly from behind. `;
            } else if (hijabFlag) {
              refPrefix = `Using the exact same Sundanese woman from Reference Image 1 (${effectiveAnchor}) as the primary facial and modest hijab anchor, and wearing the exact same outfit and full-body proportions from Reference Image 2 (${bodyAnchorFile}), strictly preserve her identical face, hijab wrap concealing all hair/ears/neck, and attire continuity. `;
            } else {
              refPrefix = `Using the exact same Sundanese woman from Reference Image 1 (${effectiveAnchor}) as the primary facial identity anchor, and wearing the exact same outfit and full-body proportions from Reference Image 2 (${bodyAnchorFile}), strictly preserve her identical face, hair styling, skin tone, and full attire continuity. `;
            }
          } else {
            const extraTip = spec.id === 'pack_fullbody_front'
              ? ` (Simpan hasil shot ini sebagai '${bodyAnchorFile}' untuk dijadikan Ingredient Image 2 pada Shot #10–#20.)`
              : '';
            refInstr = `Google Flow Ingredients — Lampirkan: Image 1 = ${effectiveAnchor} (Master Close-Up Face Anchor).${extraTip}`;
            if (spec.angle_visibility === 'back') {
              refPrefix = `Using the exact same Sundanese woman from Reference Image 1 (${effectiveAnchor}), maintain strict continuity of her exact hair/hijab color, texture, styling, and attire viewed strictly from behind. `;
            } else if (hijabFlag) {
              refPrefix = `Using the exact same Sundanese woman from Reference Image 1 (${effectiveAnchor}) as the primary facial identity and modest hijab anchor, strictly preserve her identical facial features and modest hijab concealing all hair, ears, and neck. `;
            } else {
              refPrefix = `Using the exact same Sundanese woman from Reference Image 1 (${effectiveAnchor}) as the primary facial identity anchor, strictly preserve her identical facial structure, features, skin tone, and hairstyle. `;
            }
          }
          const arPhrase = spec.aspect_ratio === '1:1' ? '1:1 square aspect ratio' : `${spec.aspect_ratio} vertical portrait aspect ratio`;
          const sections = [
            `${refPrefix}${artStyle.prompt_fragment}. ${framing}. ${singlePosGuard}`,
            charBlock,
            attireBlock,
          ];
          if (regaliaStr && spec.group !== 'closeup') sections.push(regaliaStr);
          sections.push(`${chromaBackdrop} Frame specification: ${arPhrase}.`);
          fullPrompt = sections.join(' \n\n');
        } else if (engine === 'sdxl_flux') {
          const sdxlStyleStr = (artStyle.extra && artStyle.extra.sdxl) ? artStyle.extra.sdxl : `official art, ${this.presets.art_style_concise || ''}`;
          if (spec.is_master_anchor) {
            refInstr = "SDXL/Flux — TAHAP 1 (Anchor): Generate tanpa IP-Adapter dulu, simpan sebagai '01_closeup_front.png' untuk FaceID/IP-Adapter.";
          } else if (useDualBodyRef) {
            refInstr = `SDXL/Flux — Lampirkan IP-Adapter FaceID: ${effectiveAnchor} + Outfit/Style Ref: ${bodyAnchorFile}.`;
          } else {
            refInstr = `SDXL/Flux — Lampirkan IP-Adapter FaceID: ${effectiveAnchor}.`;
          }
          const sections = [
            `masterpiece, best quality, ultra-detailed 8k, ${sdxlStyleStr}. ${framing}. ${singlePosGuard}`,
            charBlock,
            attireBlock,
          ];
          if (regaliaStr && spec.group !== 'closeup') sections.push(regaliaStr);
          sections.push(chromaBackdrop);
          fullPrompt = sections.join(' \n\n');

          negPrompt = `${this.presets.negative_prompt_default || ''}, ${singleNegGuard}, western features, heavy makeup, tan skin, sunburn, dark skin, distorted fingers, bad hands, cluttered background`;
          if (hijabFlag) negPrompt = `${negPrompt}, ${HIJAB_NEGATIVE_TOKENS}`;
          if (!regaliaFlags.acacia_hairpin) negPrompt = `${negPrompt}, ${noHairpinNeg}`;
          const negExtra = (artStyle.extra && artStyle.extra.neg) ? artStyle.extra.neg.trim() : '';
          if (negExtra) negPrompt = `${negPrompt}, ${negExtra}`;
        } else if (engine === 'midjourney') {
          const params = [`--ar ${spec.aspect_ratio}`, '--stylize 250'];
          if (spec.is_master_anchor) {
            refInstr = 'Midjourney — TAHAP 1 (Anchor): Generate tanpa --cref dulu, lalu unggah hasilnya dan pakai URL/path sebagai --cref pada shot #02–#20.';
          } else if (useDualBodyRef) {
            params.push(`--cref ${effectiveAnchor} ${bodyAnchorFile}`);
            params.push(`--cw ${p.cw_weight || 80}`);
            refInstr = `Midjourney — Dual --cref: ${effectiveAnchor} + ${bodyAnchorFile} (--cw ${p.cw_weight || 80}).`;
          } else {
            params.push(`--cref ${effectiveAnchor}`);
            params.push(`--cw ${p.cw_weight || 80}`);
            refInstr = `Midjourney — --cref: ${effectiveAnchor} (--cw ${p.cw_weight || 80}).`;
          }
          const sections = [
            `${artStyle.prompt_fragment}. ${framing}. ${singlePosGuard}`,
            charBlock,
            attireBlock,
          ];
          if (regaliaStr && spec.group !== 'closeup') sections.push(regaliaStr);
          sections.push(chromaBackdrop);
          fullPrompt = `${sections.join(' \n\n')} \n\n${params.join(' ')}`;
        } else {
          let continuityTail = '';
          if (spec.is_master_anchor) {
            refInstr = 'Natural API (Gemini/Imagen) — TAHAP 1 (Anchor): Generate gambar Close-Up Depan ini dulu, lalu lampirkan hasilnya sebagai referensi wajah untuk shot #02–#20.';
          } else if (useDualBodyRef) {
            refInstr = `Natural API — Lampirkan 2 Referensi: ${effectiveAnchor} (Wajah) + ${bodyAnchorFile} (Full-Body & Busana).`;
            continuityTail = ` Maintain strict facial identity consistency with reference image 1 (${effectiveAnchor}) and exact outfit/body proportion continuity with reference image 2 (${bodyAnchorFile}).`;
          } else {
            refInstr = `Natural API — Lampirkan Referensi Wajah: ${effectiveAnchor}.`;
            continuityTail = ` Maintain strict visual identity and facial consistency with Close-Up reference image: ${effectiveAnchor}.`;
          }
          const sections = [
            `Aspect ratio ${spec.aspect_ratio}. ${artStyle.prompt_fragment}. ${framing}. ${singlePosGuard}`,
            charBlock,
            attireBlock,
          ];
          if (regaliaStr && spec.group !== 'closeup') sections.push(regaliaStr);
          sections.push(`${chromaBackdrop}${continuityTail}`);
          fullPrompt = sections.join(' \n\n');
        }

        return {
          order: spec.order,
          id: spec.id,
          group: spec.group,
          group_label: spec.group_label,
          filename: spec.filename,
          title: spec.title,
          aspect_ratio: spec.aspect_ratio,
          is_master_anchor: Boolean(spec.is_master_anchor),
          locked: isLocked,
          reference_files: refFiles,
          reference_instruction: refInstr,
          prompt_text: fullPrompt,
          negative_prompt: negPrompt,
        };
      });

      const exploreRes = this.buildCharacterExplorationPrompt(t);
      const traitsSummary = (exploreRes.traitsPayload && exploreRes.traitsPayload.summary) || 'Profil Karakter Aktif';

      return {
        anchor_unlocked: anchorUnlocked,
        effective_anchor: effectiveAnchor,
        engine,
        art_style: artStyle.name || '',
        neutral_attire: attire.name || '',
        prop_label: propLabel,
        traits_summary: traitsSummary,
        is_hijab: Boolean(exploreRes.isHijab),
        total_shots: items.length,
        unlocked_shots: items.filter(it => !it.locked).length,
        items,
      };
    }

    formatMultishotPackMarkdown(pack) {
      const items = (pack && pack.items) || [];
      const unlocked = Boolean(pack && pack.anchor_unlocked);
      const engineLabel = String((pack && pack.engine) || 'google_flow').toUpperCase();

      const lines = [
        `# 🎬 Character Multi-Shot Asset Pack (${items.length} Gambar Terpisah)`,
        `**Engine:** ${engineLabel} | **Art Style:** ${(pack && pack.art_style) || ''}`,
        `**Background:** Solid Chroma-Key Green Screen (\`#00FF00\`) | **Teks di Gambar:** Dilarang Mutlak (Zero Text)`,
        `**Profil Karakter (7 Trait):** ${(pack && pack.traits_summary) || ''}`,
        `**Busana:** ${(pack && pack.neutral_attire) || ''} | **Properti:** ${(pack && pack.prop_label) || '-'}`,
      ];

      if (unlocked) {
        lines.push(`**✅ Master Close-Up Face Anchor:** \`${pack.effective_anchor || '01_closeup_front.png'}\` (Seluruh ${items.length} prompt terbuka)`);
      } else {
        lines.push("**🔒 STATUS GATE (TAHAP 1 WAJIB):** Generate **Shot #01 (`01_closeup_front.png`)** terlebih dahulu sebagai **Master Close-Up Face Anchor**. Setelah gambar Close-Up #01 selesai dibuat, isi path/nama file referensi atau klik **Konfirmasi Anchor** untuk membuka seluruh prompt #02–#20 agar wajah tetap konsisten!");
      }
      lines.push('', '---', '');

      let currentGroup = '';
      for (const item of items) {
        if (item.group_label !== currentGroup) {
          currentGroup = item.group_label;
          lines.push(`## 📸 ${currentGroup}`, '');
        }
        const ord = String(item.order).padStart(2, '0');
        const tot = String(items.length).padStart(2, '0');
        lines.push(`### [${ord}/${tot}] \`${item.filename}\` — ${item.title} (\`${item.aspect_ratio}\`)`);
        lines.push(`* **Panduan Referensi:** ${item.reference_instruction}`);
        if (item.locked) {
          lines.push('> 🔒 **Terkunci sementara:** Generate & konfirmasi gambar Close-Up Anchor #01 (`01_closeup_front.png`) terlebih dahulu agar referensi wajah pada prompt ini valid dan konsisten.', '');
        } else {
          lines.push('', '```text', item.prompt_text, '```');
          if (item.negative_prompt) {
            lines.push('', '**Negative Prompt:**', '```text', item.negative_prompt, '```');
          }
          lines.push('');
        }
        lines.push('---', '');
      }
      return lines.join('\n');
    }

    _resolveMatrixAttire(selectedAttireId, hijabFlag, fallbackAttireId) {
      // Aturan Bisnis Kompatibilitas Busana Hijab (Auto-Fallback Modest):
      // Jika busana pilihan sudah modest_compatible=true, semua gaya rambut & hijab memakai 1 busana yang sama.
      // Jika busana pilihan non-modest, khusus 6 gaya Hijab otomatis fallback ke busana modest agar tetap syar'i/konsisten.
      const attires = Array.isArray(this.traits.neutral_attires) ? this.traits.neutral_attires : [];
      const selected = _findTraitById(attires, selectedAttireId) || attires[0] || { id: '', name: 'Neutral Attire', prompt_fragment: '', extra: {} };
      if (!hijabFlag) return { attire: selected, usedFallback: false };
      if (selected.extra && selected.extra.modest_compatible) {
        return { attire: selected, usedFallback: false };
      }
      const defaultFallbackId = this.traits.default_hijab_fallback_attire_id || 'attire_modest_ivory_longsleeve_mockneck';
      let fallback = _findTraitById(attires, fallbackAttireId);
      if (!fallback || !(fallback.extra && fallback.extra.modest_compatible)) {
        fallback = _findTraitById(attires, defaultFallbackId) || attires.find(a => a.extra && a.extra.modest_compatible) || selected;
      }
      return { attire: fallback, usedFallback: true };
    }

    _adaptAttireForHalfbody(attireFragment) {
      // Aturan Bisnis Framing Half-Body: hilangkan penyebutan alas kaki agar model tidak zoom-out ke full-body.
      const cleaned = String(attireFragment || '')
        .replace(', and sleek minimalist footwear', '')
        .trim()
        .replace(/\.+$/, '');
      return `Upper Attire (Half-Body Framing): ${cleaned} (framed cleanly from top of head down to upper thighs and hips; lower legs and footwear outside frame).`;
    }

    buildHairstyleMatrixPack(traitsConfig, matrixConfig) {
      // Aturan Bisnis Mode Matrix Gaya Rambut & Hijab Tanpa Master Reference:
      // 1. Murni text-to-image standalone: DILARANG menyisipkan Reference Image / Ingredients / --cref / IP-Adapter.
      // 2. Framing terkunci setengah badan (Half-Body 2:3) dari 4 sudut (Depan, 3/4, Side Profile, Belakang).
      // 3. Silent Anklet, Aki Bolang, dan nametag teks disupresi otomatis agar framing half-body & zero-text terjaga.
      const t = traitsConfig || {};
      const m = Object.assign({
        scope: 'all',
        include_front: true,
        include_three_quarter: true,
        include_side_profile: true,
        include_back: true,
        backdrop_id: 'backdrop_neutral_studio',
        hijab_fallback_attire_id: this.traits.default_hijab_fallback_attire_id || 'attire_modest_ivory_longsleeve_mockneck',
        target_engine_id: 'google_flow',
        seed: '',
      }, matrixConfig || {});

      const scope = ['all', 'non_hijab', 'hijab'].includes(String(m.scope || '').toLowerCase())
        ? String(m.scope).toLowerCase()
        : 'all';

      const allHairstyles = Array.isArray(this.traits.hairstyles) ? this.traits.hairstyles : [];
      const selectedHairstyles = [];
      allHairstyles.forEach((hair, idx) => {
        const isHijab = Boolean(hair.extra && hair.extra.is_hijab);
        if (scope === 'non_hijab' && isHijab) return;
        if (scope === 'hijab' && !isHijab) return;
        selectedHairstyles.push({ index: idx + 1, hair, isHijab });
      });

      const allAngles = Array.isArray(this.traits.hairstyle_matrix_angles) && this.traits.hairstyle_matrix_angles.length
        ? this.traits.hairstyle_matrix_angles
        : [
          {
            id: 'front',
            code: 'a',
            label: 'Tampak Depan (Front)',
            filename_suffix: 'front',
            angle_visibility: 'front',
            aspect_ratio: '2:3',
            framing_prompt: 'Medium half-body studio portrait framed cleanly from top of head down to upper thighs and hips, facing directly straight forward toward the camera at eye level',
          },
          {
            id: 'three_quarter',
            code: 'b',
            label: 'Agak Menyamping (3/4 View)',
            filename_suffix: '3q',
            angle_visibility: 'three_quarter',
            aspect_ratio: '2:3',
            framing_prompt: 'Medium half-body studio portrait framed cleanly from top of head down to upper thighs and hips, turned gracefully at a 35-to-45-degree three-quarter (3/4) angle',
          },
          {
            id: 'side_profile',
            code: 'c',
            label: 'Side Profile (Samping 90°)',
            filename_suffix: 'side_profile',
            angle_visibility: 'side_profile',
            aspect_ratio: '2:3',
            framing_prompt: 'Medium half-body studio portrait framed cleanly from top of head down to upper thighs and hips in a strict 90-degree side profile view facing strictly to the right, head, chest, waist, and hips aligned continuously rightward with zero torso or hip twist',
          },
          {
            id: 'back',
            code: 'd',
            label: 'Tampak Belakang (Back 180°)',
            filename_suffix: 'back',
            angle_visibility: 'back',
            aspect_ratio: '2:3',
            framing_prompt: 'Medium half-body studio rear study framed cleanly from back of head down to upper thighs and hips viewed strictly from directly behind (180-degree back view), face not visible',
          },
        ];

      let selectedAngles = allAngles.filter(ang => {
        if (ang.id === 'front') return Boolean(m.include_front);
        if (ang.id === 'three_quarter') return Boolean(m.include_three_quarter);
        if (ang.id === 'side_profile') return Boolean(m.include_side_profile);
        if (ang.id === 'back') return Boolean(m.include_back);
        return false;
      });
      if (!selectedAngles.length) selectedAngles = [allAngles[0]];

      const artStyle = _findTraitById(this.traits.art_styles, t.art_style_id) || { name: 'Semi-Realistic', prompt_fragment: this.presets.art_style_master || '', extra: {} };
      const backdrops = Array.isArray(this.traits.hairstyle_matrix_backdrops) ? this.traits.hairstyle_matrix_backdrops : [];
      const backdrop = _findTraitById(backdrops, m.backdrop_id) || backdrops[0] || {
        id: 'backdrop_neutral_studio',
        name: '1. Clean Neutral Warm Studio',
        prompt_fragment: 'Backdrop & Studio Lighting: Clean neutral warm-cream studio backdrop with soft seamless diffused studio key lighting, zero furniture, zero background clutter. Strictly no text, no letters, no logos, no captions, and no watermarks anywhere in the image.',
        extra: { sdxl: 'clean neutral warm studio backdrop, soft diffused studio lighting', neg_extra: '' },
      };

      const baseAttire = _findTraitById(this.traits.neutral_attires, t.neutral_attire_id) || { id: '', name: 'Neutral Attire', prompt_fragment: '', extra: {} };
      const baseAttireIsModest = Boolean(baseAttire.extra && baseAttire.extra.modest_compatible);
      const fallbackResolved = this._resolveMatrixAttire('__force_fallback__', true, m.hijab_fallback_attire_id).attire;
      const engine = String(m.target_engine_id || 'google_flow').toLowerCase();

      const rawSeed = String(m.seed || '').trim();
      const cleanSeed = /^\d+$/.test(rawSeed) ? rawSeed : '';

      const singlePosGuard = this.traits.single_frame_positive_guard || 'Single standalone image of one solo person only, centered full-frame composition, no split screen, no multi-angle grid, no turnaround sheet, no collage, no duplicate character. Strictly NO text anywhere in the image: no letters, no words, no labels, no titles, no banners, no captions, no typography, no logos, no watermarks, no signatures, no numbers, and no written name tags.';
      const singleNegGuard = this.traits.single_frame_negative_guard || 'multiple views, split screen, collage, grid, turnaround sheet, character sheet, multiple people, duplicate character, inset panel, text, text overlay, letters, words, typography, title, header, banner, label, caption, subtitle, logo, watermark, signature, name tag, writing, numbers, UI, gradient background, textured background, studio furniture, room interior, patterned backdrop, green color spill';

      // Half-body regalia only (omit Silent Anklet on ankle & text nametag)
      const regaliaFlags = this._getEffectiveRegaliaFlags(t);
      const noHairpinNeg = this.traits.no_hairpin_negative_tokens || 'wooden hairpin, hairpin, hair stick, kanzashi, hair ornament, hair brooch';
      const regaliaStr = this._buildRegaliaDetailsString(regaliaFlags, false);

      const items = [];
      const hairstyleGroups = [];
      let orderCounter = 0;
      let anyModestFallback = false;

      const stripNum = (s) => String(s || '').replace(/^\d+\.\s*/, '').trim();

      selectedHairstyles.forEach(({ index: hairIdx, hair, isHijab }) => {
        const resolvedAttire = this._resolveMatrixAttire(t.neutral_attire_id, isHijab, m.hijab_fallback_attire_id);
        const attireOpt = resolvedAttire.attire;
        const usedFallback = resolvedAttire.usedFallback;
        if (usedFallback) anyModestFallback = true;

        const attireBlock = this._adaptAttireForHalfbody(attireOpt.prompt_fragment || '');
        const hairSlug = String(hair.id || 'style').toLowerCase().replace(/^hair_/, '') || 'style';
        const iterTraits = Object.assign({}, t, {
          hairstyle_id: hair.id,
          neutral_attire_id: attireOpt.id,
        });

        hairstyleGroups.push({
          hairstyle_id: hair.id,
          hairstyle_index: hairIdx,
          hairstyle_name: hair.name,
          is_hijab: isHijab,
          attire_name: attireOpt.name,
          used_modest_fallback: usedFallback,
          shot_count: selectedAngles.length,
        });

        selectedAngles.forEach((ang) => {
          orderCounter += 1;
          const framingText = this._sanitizeBackFramingForRegalia(ang.framing_prompt, regaliaFlags.acacia_hairpin);
          const charInfo = this._buildAngleAwareCharacterBlock(iterTraits, ang.angle_visibility, engine === 'sdxl_flux');
          const charBlock = charInfo.text;

          let fullPrompt = '';
          let negPrompt = null;

          if (engine === 'sdxl_flux') {
            const sdxlStyleStr = (artStyle.extra && artStyle.extra.sdxl) ? artStyle.extra.sdxl : `official art, ${this.presets.art_style_concise || ''}`;
            const sdxlBackdrop = (backdrop.extra && backdrop.extra.sdxl) ? backdrop.extra.sdxl : 'clean neutral warm studio backdrop, soft studio lighting';
            const sections = [
              `masterpiece, best quality, ultra-detailed 8k, ${sdxlStyleStr}. ${framingText}. ${singlePosGuard}`,
              charBlock,
              attireBlock,
            ];
            if (regaliaStr) sections.push(regaliaStr);
            sections.push(`Setting: ${sdxlBackdrop}. Strictly no text, no watermark.`);
            fullPrompt = sections.join(' \n\n');

            negPrompt = `${this.presets.negative_prompt_default || ''}, ${singleNegGuard}, full body, shoes, feet visible, western features, heavy makeup, tan skin, sunburn, dark skin, distorted fingers, bad hands, cluttered background`;
            if (isHijab) negPrompt = `${negPrompt}, ${HIJAB_NEGATIVE_TOKENS}`;
            if (!regaliaFlags.acacia_hairpin) negPrompt = `${negPrompt}, ${noHairpinNeg}`;
            const negExtra = (artStyle.extra && artStyle.extra.neg) ? artStyle.extra.neg.trim() : '';
            if (negExtra) negPrompt = `${negPrompt}, ${negExtra}`;
            const backdropNeg = (backdrop.extra && backdrop.extra.neg_extra) ? backdrop.extra.neg_extra.trim() : '';
            if (backdropNeg && !negPrompt.includes(backdropNeg)) negPrompt = `${negPrompt}, ${backdropNeg}`;
          } else if (engine === 'midjourney') {
            const params = [`--ar ${ang.aspect_ratio}`, '--stylize 250'];
            if (cleanSeed) params.push(`--seed ${cleanSeed}`);
            const sections = [
              `${artStyle.prompt_fragment}. ${framingText}. ${singlePosGuard}`,
              charBlock,
              attireBlock,
            ];
            if (regaliaStr) sections.push(regaliaStr);
            sections.push(backdrop.prompt_fragment);
            fullPrompt = `${sections.join(' \n\n')} \n\n${params.join(' ')}`;
          } else if (engine === 'google_flow') {
            const sections = [
              `${artStyle.prompt_fragment}. ${framingText}. ${singlePosGuard}`,
              charBlock,
              attireBlock,
            ];
            if (regaliaStr) sections.push(regaliaStr);
            sections.push(`${backdrop.prompt_fragment} Frame specification: ${ang.aspect_ratio} vertical portrait aspect ratio.`);
            fullPrompt = sections.join(' \n\n');
          } else {
            const sections = [
              `Aspect ratio ${ang.aspect_ratio}. ${artStyle.prompt_fragment}. ${framingText}. ${singlePosGuard}`,
              charBlock,
              attireBlock,
            ];
            if (regaliaStr) sections.push(regaliaStr);
            sections.push(backdrop.prompt_fragment);
            fullPrompt = sections.join(' \n\n');
          }

          const filename = `${String(hairIdx).padStart(2, '0')}${ang.code}_${hairSlug}_${ang.filename_suffix}.png`;
          items.push({
            order: orderCounter,
            id: `matrix_${hair.id}_${ang.id}`,
            hairstyle_id: hair.id,
            hairstyle_index: hairIdx,
            hairstyle_name: hair.name,
            is_hijab: isHijab,
            angle_id: ang.id,
            angle_label: ang.label,
            filename,
            title: `${stripNum(hair.name)} — ${ang.label}`,
            aspect_ratio: ang.aspect_ratio,
            attire_id: attireOpt.id,
            attire_name: attireOpt.name,
            used_modest_fallback: usedFallback,
            prompt_text: fullPrompt,
            negative_prompt: negPrompt,
          });
        });
      });

      const colorOpt = _findTraitById(this.traits.hair_colors, t.hair_color_id) || {};
      const faceOpt = _findTraitById(this.traits.face_shapes, t.face_shape_id) || {};
      const skinOpt = _findTraitById(this.traits.skin_complexions, t.skin_complexion_id || t.complexion_id) || {};
      const eyeOpt = _findTraitById(this.traits.eye_types, t.eye_type_id) || {};
      const detailOpt = _findTraitById(this.traits.facial_details, t.facial_detail_id) || {};
      const exprOpt = _findTraitById(this.traits.expressions, t.expression_id) || {};
      const physicalSummary = `Warna Rambut (Non-Hijab): ${stripNum(colorOpt.name)} | Wajah: ${stripNum(faceOpt.name)} | Kulit: ${stripNum(skinOpt.name)} | Mata: ${stripNum(eyeOpt.name)} | Detail: ${stripNum(detailOpt.name)} | Ekspresi: ${stripNum(exprOpt.name)}`;

      const scopeLabels = {
        all: 'Semua Gaya (18 Non-Hijab + 6 Hijab)',
        non_hijab: 'Hanya Non-Hijab (18 Gaya)',
        hijab: 'Hanya Hijab (6 Gaya)',
      };

      return {
        mode: 'hairstyle_matrix',
        no_reference: true,
        engine,
        art_style: artStyle.name || '',
        scope,
        scope_label: scopeLabels[scope] || scope,
        backdrop_id: backdrop.id,
        backdrop_label: backdrop.name || '',
        base_attire_name: baseAttire.name || '',
        base_attire_is_modest: baseAttireIsModest,
        hijab_fallback_attire_name: (fallbackResolved && fallbackResolved.name) || '',
        modest_fallback_applied: anyModestFallback,
        seed: cleanSeed,
        physical_summary: physicalSummary,
        total_hairstyles: selectedHairstyles.length,
        total_angles: selectedAngles.length,
        total_shots: items.length,
        hairstyle_groups: hairstyleGroups,
        items,
      };
    }

    formatHairstyleMatrixMarkdown(pack, filterHairstyleId = 'all') {
      const allItems = (pack && pack.items) || [];
      const items = (filterHairstyleId && filterHairstyleId !== 'all')
        ? allItems.filter(it => it.hairstyle_id === filterHairstyleId)
        : allItems;
      const engineLabel = String((pack && pack.engine) || 'google_flow').toUpperCase();
      const seedNote = (pack && pack.seed) ? ` | **Seed:** \`${pack.seed}\`` : '';

      const lines = [
        `# 💇‍♀️🧕 Matrix Eksplorasi Semua Gaya Rambut & Hijab — Setengah Badan 4 Sudut (${items.length} Prompt)`,
        `**Mode:** Standalone Text-to-Image (**Tanpa Master Reference Image**) | **Engine:** ${engineLabel}${seedNote}`,
        `**Art Style:** ${(pack && pack.art_style) || ''} | **Framing:** Half-Body (\`2:3\`) | **Teks di Gambar:** Dilarang Mutlak (Zero Text)`,
        `**Cakupan:** ${(pack && pack.scope_label) || ''} | **Backdrop:** ${(pack && pack.backdrop_label) || ''}`,
        `**Atribut Fisik Identik:** ${(pack && pack.physical_summary) || ''}`,
        `**Busana Utama:** ${(pack && pack.base_attire_name) || ''}`,
      ];
      if (pack && pack.modest_fallback_applied) {
        lines.push(`**🧕 Auto-Fallback Busana Hijab Aktif:** Busana utama non-modest; khusus gaya Hijab otomatis memakai \`${pack.hijab_fallback_attire_name || ''}\`.`);
      } else {
        lines.push('**✅ Busana Seragam:** Seluruh gaya rambut & hijab memakai busana yang identik.');
      }
      lines.push('', '---', '');

      let currentHairId = '';
      const totalCount = items.length;
      items.forEach((item, idx) => {
        if (item.hairstyle_id !== currentHairId) {
          currentHairId = item.hairstyle_id;
          const icon = item.is_hijab ? '🧕' : '💇';
          const fallbackTag = item.used_modest_fallback ? ' *(Auto-Fallback Busana Modest)*' : '';
          lines.push(`## ${icon} ${item.hairstyle_name}${fallbackTag}`);
          lines.push(`* **Busana:** ${item.attire_name}`, '');
        }
        const ord = String(idx + 1).padStart(2, '0');
        const tot = String(totalCount).padStart(2, '0');
        lines.push(`### [${ord}/${tot}] \`${item.filename}\` — ${item.angle_label} (\`${item.aspect_ratio}\`)`);
        lines.push('* **Mode Referensi:** Tanpa Master Reference (Standalone Text-to-Image)', '');
        lines.push('```text', item.prompt_text, '```');
        if (item.negative_prompt) {
          lines.push('', '**Negative Prompt:**', '```text', item.negative_prompt, '```');
        }
        lines.push('', '---', '');
      });

      return lines.join('\n');
    }

    /**
     * Build Style-Shot-Subject-First compacted text-to-image preview payloads
     * for Tier 1 free web providers (Pollinations GET URL & AI Horde POST JSON).
     * Keeps Pollinations ultra-tight (~450-560 chars, ~70-85 words) so Art Style,
     * Shot, Hairstyle, Pose, Outfit, and Setting ALL fit inside CLIP's primary
     * 77-token window instead of fading out or rendering empty rooms.
     */
    buildWebImagePreviewPayloads(config, maxPollinationsChars = 580) {
      const cfg = Object.assign({}, config || {}, {
        target_engine_id: 'sdxl_flux',
      });
      const resolved = this._resolvePromptComponents(cfg);
      const sdxlGen = this.generate(cfg);
      const arId = cfg.aspect_ratio_id || '16:9';
      const dimensions = getPreviewDimensions(arId);

      // 1. Concise Art Style (<= 58 chars)
      const rawStyle = (resolved.selectedStyle && resolved.selectedStyle.extra && resolved.selectedStyle.extra.sdxl)
        ? resolved.selectedStyle.extra.sdxl
        : (this.presets.art_style_concise || '');
      const cleanStyle = sanitizeVisualFragment(rawStyle)
        .replace(/^(?:masterpiece|best quality|ultra-detailed 8k|official art|raw photo),?\s*/gi, '')
        .replace(/,?\s*(?:crisp focus|8k resolution|8k uhd|high resolution|photorealistic lighting)+\.?/gi, '')
        .split(',')[0]
        .trim();
      const stylePart = trimToSentenceOrWord(cleanStyle, 58).replace(/[.,]+$/, '');

      // 2. Concise Camera Shot (avoid 'close-up' face zoom bias; strengthen full_body head-to-toe cues)
      const rawAngle = sanitizeVisualFragment(resolved.angle.prompt_text || '');
      let firstAngleClause = rawAngle.split(/[.,]/)[0].trim();
      if (resolved.angle && resolved.angle.id === 'medium_shot') {
        firstAngleClause = 'waist-up medium shot';
      } else if (resolved.angle && resolved.angle.id === 'full_body') {
        firstAngleClause = 'full-length head-to-toe shot, shoes visible on floor';
      }
      const shotPart = trimToSentenceOrWord(firstAngleClause, 60).replace(/[.,]+$/, '');

      // 3. Subject + Hair/Hijab (<= 115 chars)
      const physicalRaw = resolveAlunaPhysicalPrompt(
        resolved.selectedRef,
        cfg.custom_hair_trait || '',
        true,
        this.presets,
        cfg.custom_character_traits,
        this.traits
      );
      const physicalClean = sanitizeVisualFragment(physicalRaw);
      let hairPhrase = 'wavy black hair in high bun with wooden hairpin';
      const sentences = physicalClean.split(/\.\s+/).map((s) => s.trim()).filter(Boolean);
      const hairSentence = sentences.find((s) => /\b(hijab|headwear|hair|bun|braid|chignon|ponytail)\b/i.test(s));
      if (hairSentence) {
        hairPhrase = hairSentence
          .replace(/^Headwear\s*&\s*Hijab:\s*/i, '')
          .replace(/^Hair:\s*/i, '')
          .replace(/^Her\s+/i, '')
          .replace(/\bGlossy wavy black hair\b/i, 'wavy black hair')
          .replace(/\bsecured with a carved rustic dark acacia wulung\b/gi, 'with')
          .replace(/\bhigh neat bun\b/i, 'high bun')
          .replace(/\.+$/, '')
          .trim();
      }
      const subjectPart = trimToSentenceOrWord(
        `23-year-old Indonesian woman, ${hairPhrase}`,
        115
      ).replace(/[.,]+$/, '');

      // 4. Pose (core posture/expression, <= 78 chars)
      const poseClean = trimToSentenceOrWord(
        sanitizeVisualFragment(resolved.posePrompt || '')
          .replace(/\bwith poised, graceful posture\b/gi, 'poised')
          .replace(/\bin a courteous retail gesture\b/gi, ''),
        78
      ).replace(/[.,]+$/, '');

      // 5. Outfit (preserve upper garments AND lower/footwear so full-body framing has legs/shoes)
      const rawOutfit = sanitizeVisualFragment(resolved.outfitPrompt || '')
        .replace(/\btailored slim-fit\b/gi, '')
        .replace(/\bfeaturing princess seams and cream edge trim\b/gi, '')
        .replace(/\bfitting snugly around her slender waist with an adjustable back-cinch buckle\b/gi, '')
        .replace(/\bmagnetic acrylic nametag pinned to the LEFT CHEST reading\s*['"][^'"]*['"]/gi, '')
        .replace(/\bmagnetic acrylic nametag pinned to the LEFT CHEST reading\b/gi, '')
        .replace(/\bshort-sleeved collared\b/gi, 'collared')
        .replace(/\btied with a neat bow at the natural high waist[^.;]*/gi, '')
        .replace(/\bcut cleanly at the ankle\b/gi, '')
        .replace(/\bwith ergonomic white soles\b/gi, '')
        .replace(/\bhigh-waisted\b/gi, '')
        .replace(/\bslim-straight\b/gi, '')
        .replace(/^A\s+/i, 'a ')
        .replace(/^An\s+/i, 'an ')
        .replace(/\s+/g, ' ')
        .replace(/\s+,/g, ',')
        .trim();
      const outfitClauses = rawOutfit
        .split(/[;.]/)
        .map((c) => c.trim().replace(/^layered over\s+/i, 'over ').replace(/^completing the ensemble with\s+/i, '').replace(/^paired with\s+/i, ''))
        .filter((c) => c && c.length > 2);

      // When outfit has many layers, prioritize first 2 upper clauses + last 2 lower/footwear clauses
      const prioritizedClauses = outfitClauses.length > 4
        ? [...outfitClauses.slice(0, 2), ...outfitClauses.slice(-2)]
        : outfitClauses;

      const compactOutfit = [];
      let outfitLen = 0;
      for (const clause of prioritizedClauses) {
        const shortClause = trimToSentenceOrWord(clause, 48).replace(/[.,]+$/, '');
        if (!shortClause) continue;
        if (outfitLen + shortClause.length + 2 > 180 && compactOutfit.length > 0) break;
        compactOutfit.push(shortClause);
        outfitLen += shortClause.length + 2;
      }
      const attirePart = compactOutfit.length
        ? `wearing ${compactOutfit.join(', ')}`
        : '';

      // 6. Setting + Lighting (concise backdrop AFTER subject & attire, <= 125 chars)
      const rawScene = sanitizeVisualFragment(resolved.sceneTextSdxl || '')
        .replace(/\bCrisp early morning at 06:30 AM inside the cozy, pristine modern interior of\b/gi, 'inside')
        .replace(/\billuminating delicate dancing dust motes and long diagonal shadows across polished wood-vinyl floors\b/gi, 'morning sunlight')
        .trim();
      const scenePart = trimToSentenceOrWord(rawScene, 125).replace(/[.,]+$/, '');

      // 7. Optional cues (compact, <= 55 chars)
      const extras = [];
      if (cfg.custom_details && cfg.custom_details.trim()) {
        extras.push(trimToSentenceOrWord(sanitizeVisualFragment(cfg.custom_details), 45));
      }
      if (cfg.include_aki_bolang) {
        extras.push('calico cat nearby');
      }
      if (cfg.include_clan_regalia && extras.length < 2) {
        extras.push('braided wrist cord');
      }

      const leadClause = [stylePart, shotPart ? `${shotPart} of a ${subjectPart}` : subjectPart]
        .filter(Boolean)
        .join(', ');
      const isMasterPoseSheet = cfg.pose_id === 'pose_master_reference_sheet_hero_angles';
      const sheetHeaderPart = isMasterPoseSheet
        ? `with top title banner text "${trimToSentenceOrWord(formatSheetOutfitLabel(resolved.outfitName), 64)}"`
        : '';
      const bodyClause = [poseClean, sheetHeaderPart, attirePart, scenePart, extras.join(', ')]
        .filter(Boolean)
        .join(', ');

      const orderedParts = [leadClause, bodyClause].filter(Boolean);

      let pollinationsPrompt = orderedParts
        .map((s) => s.replace(/\.+$/, '').trim())
        .filter(Boolean)
        .join('. ') + '.';
      if (pollinationsPrompt.length > maxPollinationsChars) {
        pollinationsPrompt = trimToSentenceOrWord(pollinationsPrompt, maxPollinationsChars);
      }

      // Rich cleaned natural-language prompt for multimodal / LLM image providers (e.g. Gemini)
      const naturalGen = this.generate(
        Object.assign({}, config || {}, { target_engine_id: 'natural_api' })
      );
      const naturalPrompt = String(naturalGen.fullPrompt || '')
        .replace(/Maintain strict visual identity, hairstyle, and facial consistency with reference image:\s*[^\n.]*\.?/gi, '')
        .replace(/\bassets\/[^\s,;]+/g, '')
        .replace(/[ \t]+/g, ' ')
        .replace(/\n{3,}/g, '\n\n')
        .trim();

      return {
        dimensions,
        aspectRatioId: arId,
        pollinationsPrompt,
        hordePrompt: compactPromptForWebImage(
          sdxlGen.fullPrompt,
          2200,
          this.presets
        ),
        naturalPrompt,
        negativePrompt: sdxlGen.negativePrompt || '',
        metadata: sdxlGen.metadata,
      };
    }
  }

  const PREVIEW_DIMENSIONS = {
    '16:9': { width: 1024, height: 576 },
    '2:3':  { width: 768,  height: 1152 },
    '9:16': { width: 576,  height: 1024 },
    '1:1':  { width: 1024, height: 1024 },
    '4:5':  { width: 832,  height: 1024 },
    '3:4':  { width: 768,  height: 1024 },
    '3:2':  { width: 1152, height: 768 },
    '21:9': { width: 1344, height: 576 },
  };

  function getPreviewDimensions(aspectRatioId) {
    return PREVIEW_DIMENSIONS[aspectRatioId] || PREVIEW_DIMENSIONS['16:9'];
  }

  function sanitizeVisualFragment(text) {
    if (!text) return '';
    return String(text)
      .replace(/--[a-zA-Z0-9_-]+(?:\s+(?!--)\S+)*/g, ' ')
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/\bassets\/[^\s,;]+/g, ' ')
      // Strip Indonesian/lore parenthetical notes that dilute English diffusion models
      .replace(/\((?:Teh Luna|kulit putih cerah berseri|Pasak Pangeker Mana[^)]*)\)/gi, '')
      .replace(/\bAluna Arundati Buana\b/gi, '')
      .replace(/,?\s*162cm\/50kg/gi, '')
      .replace(/\bon Jalan Dipatiukur Bandung\b/gi, 'in Bandung')
      .replace(/\bof BumiMart convenience store\b/gi, 'of a modern convenience cafe store')
      .replace(/\s+/g, ' ')
      .replace(/\s+,/g, ',')
      .replace(/\s+\./g, '.')
      .replace(/,\s*,+/g, ',')
      .replace(/\.\.+/g, '.')
      .trim();
  }

  function findLastSentenceBoundary(slice) {
    const matches = slice.matchAll(/\.(?=\s|$)/g);
    let last = -1;
    for (const m of matches) {
      last = m.index;
    }
    return last;
  }

  function stripDanglingTailWords(text) {
    return text
      .replace(/[\s,]+$/, '')
      .replace(/(?:\s+\b(?:a|an|the|in|on|at|with|of|to|for|from|and|or|over|by|through|across|along|near|beside|around|into|onto|toward|towards|behind|under|above|below|between))+$/gi, '')
      .trim();
  }

  function trimToSentenceOrWord(text, maxChars) {
    if (!text) return '';
    const clean = text.trim();
    if (clean.length <= maxChars) return clean;
    if (maxChars <= 16) return clean.slice(0, maxChars).trim();

    const slice = clean.slice(0, maxChars);
    const lastPeriod = findLastSentenceBoundary(slice);
    if (lastPeriod >= Math.floor(maxChars * 0.5)) {
      return slice.slice(0, lastPeriod + 1).trim();
    }
    const lastComma = slice.lastIndexOf(',');
    if (lastComma >= Math.floor(maxChars * 0.6)) {
      return stripDanglingTailWords(slice.slice(0, lastComma));
    }
    const lastSpace = slice.lastIndexOf(' ');
    if (lastSpace > 0) {
      return stripDanglingTailWords(slice.slice(0, lastSpace));
    }
    return slice.trim();
  }

  function compactPromptForWebImage(rawPrompt, maxChars = 1400, presets = null) {
    if (!rawPrompt) return '';
    let p = String(rawPrompt)
      // Strip Midjourney CLI flags (--ar 16:9, --stylize 250, --cref ..., --cw 80)
      .replace(/--[a-zA-Z0-9_-]+(?:\s+(?!--)\S+)*/g, ' ')
      // Strip URLs and local asset paths that free text-to-image endpoints cannot read
      .replace(/https?:\/\/\S+/g, ' ')
      .replace(/\bassets\/[^\s,;]+/g, ' ')
      .replace(/Maintain strict visual identity, hairstyle, and facial consistency with reference image:\s*\.?/gi, ' ');

    if (presets) {
      const pairs = [
        [presets.aluna_baseline_physical, presets.aluna_physical_concise],
        [presets.clan_regalia_accessories, presets.clan_regalia_concise],
        [presets.familiar_aki_bolang, presets.familiar_bolang_concise],
        [presets.lunar_ward_layer, presets.lunar_ward_concise],
        [presets.art_style_master, presets.art_style_concise],
      ];
      pairs.forEach(([longStr, shortStr]) => {
        if (longStr && shortStr) {
          p = p.split(longStr).join(shortStr);
        }
      });
    }

    const rawSections = p
      .split(/\n\s*\n/)
      .map((s) =>
        s
          .replace(/Scene\s*&\s*Setting:\s*/gi, 'Setting: ')
          .replace(/Character\s*&\s*Pose:\s*/gi, 'Character: ')
          .replace(/Sacred Clan Regalia:\s*/gi, 'Regalia: ')
          .replace(/Familiar Mentor:\s*/gi, 'Familiar: ')
          .replace(/Additional Details:\s*/gi, '')
          .replace(/\s+/g, ' ')
          .replace(/\.\.+/g, '.')
          .trim()
      )
      .filter(Boolean);

    if (rawSections.length === 0) return '';
    const joined = rawSections.join(' ');
    if (joined.length <= maxChars) return joined;

    if (rawSections.length === 1) {
      return trimToSentenceOrWord(rawSections[0], maxChars);
    }

    // Allocate character budget proportionally across sections so key elements
    // (Style, Setting, Character+Pose, Attire, Details) are all preserved.
    const totalLen = rawSections.reduce((acc, s) => acc + s.length, 0);
    const separatorReserve = Math.max(0, rawSections.length - 1);
    const available = Math.max(120, maxChars - separatorReserve);

    const compacted = rawSections.map((sec) => {
      const share = Math.max(80, Math.floor((sec.length / totalLen) * available));
      return trimToSentenceOrWord(sec, share);
    });

    let result = compacted.join(' ').replace(/\s+/g, ' ').trim();
    if (result.length > maxChars) {
      result = trimToSentenceOrWord(result, maxChars);
    }
    return result;
  }

  return {
    PromptGenerator,
    resolveAlunaPhysicalPrompt,
    resolveActiveCharacterTraits,
    isHijabActive,
    PREVIEW_DIMENSIONS,
    getPreviewDimensions,
    compactPromptForWebImage,
  };
});
