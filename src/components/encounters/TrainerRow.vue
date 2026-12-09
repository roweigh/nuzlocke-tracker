<script setup lang="ts">
import { computed, ref } from 'vue'
import { mdiPokeball } from '@mdi/js'

import { trainerSpriteUrl, type LevelCap } from '@/data/progression/b2w2LevelCaps'

import { useProgressStore } from '@/stores/progress'
import { useSettingsStore } from '@/stores/settings'
import { useShareStore } from '@/stores/share'

import BaseIcon from '../base/BaseIcon.vue'
import TeamMon from '../TeamMon.vue'
import TypeChips from '../TypeChips.vue'

/**
 * A level-cap milestone in the location list, styled like an encounter row (not expandable):
 * [trainer] [name + type / place] … [team, strongest first] [Lvl Cap N]. Click to mark beaten.
 */
const props = defineProps<{ cap: LevelCap }>()

const progress = useProgressStore()
const settings = useSettingsStore()
const share = useShareStore()

const spriteFailed = ref(false)

const beaten = computed(() => progress.isBeaten(props.cap.id))
const isNext = computed(() => progress.nextCap?.id === props.cap.id)
const specialty = computed(() => [{ name: props.cap.specialty, id: 0 }])

/** Weakest first, so the ace sits last (next to the level cap); ties keep battle order. */
const team = computed(() =>
  props.cap.team
    .map((m, i) => ({ m, i }))
    .sort((a, b) => a.m.level - b.m.level || a.i - b.i)
    .map(({ m }) => m),
)

const ariaLabel = computed(
  () =>
    `${props.cap.name}, ${props.cap.place}, level cap ${props.cap.level}. ` +
    (beaten.value ? 'Beaten' : share.guest ? 'Not beaten yet' : 'Mark as beaten'),
)

function toggle() {
  if (!share.guest) {
    progress.toggle(props.cap.id)
  }
}
</script>

<template>
  <div
    class="cap-row"
    :data-cap="cap.id"
    :class="{ beaten, next: isNext, readonly: share.guest, 'soul-link': settings.soulLink }"
    :role="share.guest ? undefined : 'button'"
    :tabindex="share.guest ? undefined : 0"
    :aria-pressed="share.guest ? undefined : beaten"
    :aria-label="ariaLabel"
    @click="toggle"
    @keydown.enter.prevent="toggle"
    @keydown.space.prevent="toggle"
  >
    <span class="trainer">
      <img
        v-if="!spriteFailed"
        :src="trainerSpriteUrl(cap.trainerSprite)"
        alt=""
        width="80"
        height="80"
        @error="spriteFailed = true"
      />
      <BaseIcon v-if="beaten" class="beaten-overlay" :icon="mdiPokeball" aria-hidden="true" />
    </span>

    <span class="info">
      <span class="line">
        <span class="name">{{ cap.name }}</span>
        <!-- Randomized runs: the leader's Pokémon aren't their usual type. -->
        <TypeChips v-if="!settings.randomized" class="specialty" :types="specialty" />
      </span>
      <span class="place">{{ cap.place }}</span>
    </span>

    <span class="spacer" />

    <!-- Randomizer runs: the teams aren't what the game will use, so they're hidden. -->
    <ul v-if="!settings.randomized" class="team" :aria-label="`${cap.name}'s team`">
      <TeamMon v-for="(m, i) in team" :key="i" :member="m" />
    </ul>

    <span class="cap">
      <span class="cap-label">Lvl Cap</span>
      <span class="cap-level">{{ cap.level }}</span>
    </span>
  </div>
</template>

<style scoped>
/* Same card as an encounter row (EncounterRow .row + .header), but not expandable. */
.cap-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  /* About twice an encounter row's height; everything centred vertically. */
  min-height: 7.5rem;
  padding: 0.4rem 0.9rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-background-soft);
  color: var(--color-text);
  cursor: pointer;
  user-select: none;
}

.cap-row.readonly {
  cursor: default;
}

.cap-row:hover {
  background: var(--color-background-mute);
}

.cap-row:focus-visible {
  outline: 2px solid hsla(160, 100%, 37%, 1);
  outline-offset: -2px;
}

/* The current cap: amber accent on the left edge (inset, so the card keeps its size). */
.cap-row.next {
  box-shadow: inset 3px 0 0 hsl(38, 95%, 50%);
}

.cap-row.beaten {
  opacity: 0.55;
}

.trainer {
  /* Vertical framing of the crop; nudge if faces sit too high or low. */
  --crop-top: -0px;
  --frame: 96px;
  /* How much bigger than the frame the sprite is drawn (1.5 = head to about the hips). */
  --zoom: 1.25;
  position: relative;
  flex: none;
  /* As wide as an encounter's sprite (EncounterMon .mon-sprite), so the info lines up with the
     Pokémon's. Wider than the scaled sprite, so only its bottom is cropped. */
  width: 144px;
  height: var(--frame);
  overflow: hidden;
  border-radius: 8px;
}

/* Torso-up crop: the full-body sprite drawn larger than the frame, top part showing. */
.trainer img {
  position: absolute;
  top: var(--crop-top);
  left: 50%;
  width: calc(var(--frame) * var(--zoom));
  max-width: none;
  height: calc(var(--frame) * var(--zoom));
  transform: translateX(-50%);
  image-rendering: pixelated;
}

/* Beaten: a translucent green Poké Ball over the trainer, like the skull on a fainted Pokémon.
   Dividing by the beaten row's own opacity makes it look as strong as the skull. */
.beaten-overlay {
  position: absolute;
  inset: 15%;
  width: 70%;
  height: 70%;
  color: hsl(150, 60%, 35%);
  opacity: calc(var(--culprit-opacity) / 0.55);
  filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.35));
}

.info {
  display: flex;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}

.line {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.name {
  font-size: var(--text-lg);
  font-weight: 600;
}

.place {
  font-size: var(--text-xs);
  opacity: 0.65;
}

.spacer {
  flex: 1;
}

/* Team, strongest first, pushed to the end. */
.team {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.cap {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  min-width: 3.5rem;
  line-height: 1.1;
}

/* Soul link: centred under player 2's sprite. */
.soul-link .cap {
  flex: none;
  align-items: center;
  width: 144px;
}

.cap-label {
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  opacity: 0.65;
}

.cap-level {
  font-size: var(--text-2xl);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

/* Narrow screens: the team takes its own line under the trainer info. */
@media (max-width: 640px) {
  .cap-row {
    flex-wrap: wrap;
    min-height: 6rem;
  }

  .trainer {
    --frame: 72px;
  }

  /* Long names and places wrap, instead of pushing the level cap onto its own line. */
  .info {
    flex: 1 1 0;
  }

  .line {
    flex-wrap: wrap;
    row-gap: 0;
  }

  .spacer {
    display: none;
  }

  /* Centred on its own line. */
  .team {
    order: 5;
    justify-content: center;
    width: 100%;
  }
}

/* Phones: the encounters' sprites shrink too, and the level cap has no room to spare. */
@media (max-width: 560px) {
  .trainer {
    width: 96px;
  }

  .soul-link .cap {
    align-items: flex-end;
    width: auto;
  }
}
</style>
