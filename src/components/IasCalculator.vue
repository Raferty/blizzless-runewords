<template>
  <main class="ias-page" :aria-label="t('IAS калькулятор', 'IAS Calculator')">
    <header class="ias-hero">
      <div class="ias-hero__title-group">
        <h2>{{ t("IAS Калькулятор", "IAS Calculator") }}</h2>
        <div class="ias-hero__badges">
          <span class="ias-chip ias-chip--patch">{{ IAS_CALC_PATCH }}</span>
          <a
            class="ias-chip ias-chip--source"
            :href="IAS_SOURCE_URL"
            target="_blank"
            rel="noopener noreferrer"
          >
            Warren1001 {{ IAS_CALC_VERSION }}
            <UiIcon name="arrow-up-right" :size="11" />
          </a>
        </div>
      </div>
      <div class="ias-hero__actions">
        <button type="button" class="ias-action-btn" @click="resetState">
          <UiIcon name="reset" :size="14" />
          <span>{{ t("Сбросить", "Reset") }}</span>
        </button>
        <button
          type="button"
          class="ias-action-btn ias-action-btn--primary"
          @click="copyShareLink"
        >
          <UiIcon :name="copied ? 'check' : 'copy'" :size="14" />
          <span>{{
            copied
              ? t("Ссылка скопирована", "Link copied")
              : t("Скопировать ссылку", "Copy link")
          }}</span>
        </button>
      </div>
    </header>

    <div class="ias-layout">
      <section
        class="ias-controls"
        :aria-label="t('Параметры расчёта', 'Calculator settings')"
      >
        <!-- Character & Skill -->
        <div class="ias-card">
          <div class="ias-card__head">
            <h3>{{ t("Персонаж и навык", "Character & Skill") }}</h3>
          </div>

          <div class="ias-field">
            <label class="ias-field__label">{{ t("Персонаж", "Character") }}</label>
            <UiSelect
              :model-value="state.character"
              :options="characterOptions"
              :aria-label="t('Персонаж', 'Character')"
              dropdown-class="ias-select-dropdown"
              @update:model-value="setCharacter"
            >
              <template #value="{ label }">
                <span class="ias-char-option">
                  <img
                    v-if="currentCharacter"
                    :src="`${base}${currentCharacter.portrait}`"
                    alt=""
                    width="20"
                    height="20"
                    class="ias-char-option__img"
                  />
                  <span>{{ label }}</span>
                </span>
              </template>
              <template #option="{ option }">
                <span class="ias-char-option">
                  <img
                    :src="`${base}${getCharacterPortrait(option.value)}`"
                    alt=""
                    width="20"
                    height="20"
                    class="ias-char-option__img"
                  />
                  <span>{{ option.label }}</span>
                  <span
                    v-if="isMercenary(option.value)"
                    class="ias-option-tag ias-option-tag--merc"
                  >
                    {{ t("Наёмник", "Merc") }}
                  </span>
                </span>
              </template>
            </UiSelect>
          </div>

          <div v-if="visibility.wereform" class="ias-field">
            <span class="ias-field__label">{{ t("Облик", "Wereform") }}</span>
            <div class="ias-segmented" role="group" :aria-label="t('Облик', 'Wereform')">
              <button
                v-for="wfOption in IAS_WEREFORMS"
                :key="wfOption.id"
                type="button"
                class="ias-segmented__btn"
                :aria-pressed="state.wereform === wfOption.id"
                @click="setWereform(wfOption.id)"
              >
                {{ wfOption.name[info.currentLang] }}
              </button>
            </div>
          </div>

          <div class="ias-field-row">
            <div class="ias-field">
              <label class="ias-field__label">{{ t("Навык", "Skill") }}</label>
              <UiSelect
                :model-value="state.skill"
                :options="skillOptions"
                :aria-label="t('Навык', 'Skill')"
                dropdown-class="ias-select-dropdown"
                @update:model-value="setSkill"
              >
                <template #option="{ option }">
                  <span class="ias-skill-option">
                    <span>{{ option.label }}</span>
                    <span
                      v-if="oskillSet.has(option.value)"
                      class="ias-option-tag ias-option-tag--oskill"
                    >
                      oskill
                    </span>
                  </span>
                </template>
              </UiSelect>
            </div>

            <div v-if="visibility.tableVariable" class="ias-field">
              <label class="ias-field__label">{{
                t("Таблица по", "Table variable")
              }}</label>
              <UiSelect
                :model-value="state.tableVariable"
                :options="tableVariableOptions"
                :aria-label="t('Таблица по', 'Table variable')"
                dropdown-class="ias-select-dropdown"
                @update:model-value="setTableVariable"
              />
            </div>
          </div>
        </div>

        <!-- Weapons -->
        <div v-if="visibility.primaryWeapon" class="ias-card">
          <div class="ias-card__head">
            <h3>{{ t("Оружие", "Weapons") }}</h3>
            <span v-if="result.summary.isDualWield" class="ias-mini-pill">
              {{ t("Два оружия", "Dual wield") }}
            </span>
          </div>

          <div class="ias-weapon-block">
            <div class="ias-field">
              <label class="ias-field__label">
                <IasTooltip
                  :title="t('Основное оружие', 'Primary Weapon')"
                  :text="
                    t(
                      'Основное оружие — левый слот (над перчатками).',
                      'Primary Weapon — left slot (gloves-side).'
                    )
                  "
                >
                  {{ t("Основное оружие", "Primary Weapon") }}
                </IasTooltip>
                <span class="ias-field__sub">{{
                  t("над перчатками", "gloves-side")
                }}</span>
              </label>
              <IasWeaponSelect
                :model-value="state.primaryWeapon"
                :weapons="primaryWeapons"
                :aria-label="t('Основное оружие', 'Primary Weapon')"
                @update:model-value="setPrimaryWeapon"
              />
            </div>

            <label v-if="visibility.isOneHanded" class="ias-toggle-row">
              <input
                type="checkbox"
                :checked="state.isOneHanded"
                @change="
                  setField('isOneHanded', ($event.target as HTMLInputElement).checked)
                "
              />
              <span>{{ t("В одной руке (двуручный меч)", "Wielded One-Handed") }}</span>
            </label>

            <IasNumberField
              v-if="visibility.primaryWeaponIAS"
              :model-value="state.primaryWeaponIAS"
              :label="t('WIAS основного оружия', 'Primary Weapon IAS')"
              :min="0"
              :max="IAS_LIMITS.MAX_IAS_WEAPON"
              unit="%"
              @update:model-value="setField('primaryWeaponIAS', $event)"
            />
          </div>

          <div
            v-if="visibility.secondaryWeapon"
            class="ias-weapon-block ias-weapon-block--sep"
          >
            <div class="ias-field">
              <label class="ias-field__label">
                <IasTooltip
                  :title="t('Доп. оружие', 'Secondary Weapon')"
                  :text="
                    t(
                      'Дополнительное оружие — правый слот (над сапогами).',
                      'Secondary Weapon — right slot (boots-side).'
                    )
                  "
                >
                  {{ t("Доп. оружие", "Secondary Weapon") }}
                </IasTooltip>
                <span class="ias-field__sub">{{ t("над сапогами", "boots-side") }}</span>
              </label>
              <IasWeaponSelect
                :model-value="state.secondaryWeapon"
                :weapons="secondaryWeapons"
                :aria-label="t('Доп. оружие', 'Secondary Weapon')"
                @update:model-value="setSecondaryWeapon"
              />
            </div>

            <IasNumberField
              v-if="visibility.secondaryWeaponIAS"
              :model-value="state.secondaryWeaponIAS"
              :label="t('WIAS доп. оружия', 'Secondary Weapon IAS')"
              :min="0"
              :max="IAS_LIMITS.MAX_IAS_WEAPON"
              unit="%"
              @update:model-value="setField('secondaryWeaponIAS', $event)"
            />
          </div>
        </div>

        <!-- Speed & Buffs -->
        <div v-if="hasSpeedBuffs" class="ias-card">
          <div class="ias-card__head">
            <h3>{{ t("Ускорение и баффы", "Speed & Buffs") }}</h3>
          </div>

          <div class="ias-num-grid">
            <IasNumberField
              v-if="visibility.ias"
              :model-value="state.ias"
              :label="t('IAS с экипировки', 'Gear IAS')"
              :min="0"
              :max="500"
              :step="5"
              unit="%"
              @update:model-value="setField('ias', $event)"
            />

            <IasNumberField
              v-if="visibility.fanaticism"
              :model-value="state.fanaticism"
              :label="t('Фанатизм', 'Fanaticism')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :badge="formatSkillEias('FANATICISM', state.fanaticism)"
              @update:model-value="setField('fanaticism', $event)"
            />

            <IasNumberField
              v-if="visibility.burstOfSpeed"
              :model-value="state.burstOfSpeed"
              :label="t('Ускорение (BoS)', 'Burst of Speed')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Рунное слово Мания (Hustle) даёт Ускорение всем классам',
                  'Mania (Hustle) grants Burst of Speed to all classes'
                )
              "
              :badge="formatSkillEias('BURST_OF_SPEED', state.burstOfSpeed)"
              @update:model-value="setField('burstOfSpeed', $event)"
            />

            <IasNumberField
              v-if="visibility.werewolf"
              :model-value="state.werewolf"
              :label="t('Оборотень-волк', 'Werewolf')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :badge="formatSkillEias('WEREWOLF', state.werewolf)"
              @update:model-value="setField('werewolf', $event)"
            />

            <IasNumberField
              v-if="visibility.maul"
              :model-value="state.maul"
              :label="t('Терзание (Maul)', 'Maul')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Предполагается максимальное число зарядов',
                  'Assumes maximum charge count'
                )
              "
              :badge="formatSkillEias('MAUL', state.maul)"
              @update:model-value="setField('maul', $event)"
            />

            <IasNumberField
              v-if="visibility.frenzy"
              :model-value="state.frenzy"
              :label="t('Бешенство (Frenzy)', 'Frenzy')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Предполагается максимальное число зарядов',
                  'Assumes maximum charge count'
                )
              "
              :badge="formatSkillEias('FRENZY', state.frenzy)"
              @update:model-value="setField('frenzy', $event)"
            />

            <IasNumberField
              v-if="visibility.purge"
              :model-value="state.purge"
              :label="t('Проклятие: Очищение', 'Hex: Purge')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Максимум бонуса EIAS достигается на 21-м уровне (+30)',
                  'EIAS benefit reaches maximum value at level 21 (+30)'
                )
              "
              :badge="formatSkillEias('PURGE', state.purge)"
              @update:model-value="setField('purge', $event)"
            />

            <IasNumberField
              v-if="visibility.cleave"
              :model-value="state.cleave"
              :label="t('Рассечение (Cleave)', 'Cleave')"
              :min="1"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Рассечение даёт убывающее EIAS за уровень навыка',
                  'Cleave grants diminishingly scaling EIAS per skill level'
                )
              "
              :badge="formatSkillEias('CLEAVE', state.cleave)"
              @update:model-value="setField('cleave', $event)"
            />

            <IasNumberField
              v-if="visibility.mirroredBlades"
              :model-value="state.mirroredBlades"
              :label="t('Зеркальные клинки', 'Mirrored Blades')"
              :min="1"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Зеркальные клинки дают убывающее EIAS за уровень навыка',
                  'Mirrored Blades grants diminishingly scaling EIAS per skill level'
                )
              "
              :badge="formatSkillEias('MIRRORED_BLADES', state.mirroredBlades)"
              @update:model-value="setField('mirroredBlades', $event)"
            />
          </div>

          <div v-if="visibility.markOfBear" class="ias-chips-row">
            <IasTooltip
              :title="t('Метка медведя', 'Mark of the Bear')"
              :text="
                t(
                  'Рунное слово Метаморфоза (Metamorphosis) даёт Метку медведя (+25 EIAS).',
                  'Metamorphosis grants Mark of the Bear (+25 EIAS).'
                )
              "
              plain
            >
              <button
                type="button"
                class="ias-toggle-chip ias-toggle-chip--buff"
                :aria-pressed="state.markOfBear"
                @click="setField('markOfBear', !state.markOfBear)"
              >
                <UiIcon v-if="state.markOfBear" name="check" :size="13" />
                <span>{{ t("Метка медведя", "Mark of the Bear") }}</span>
                <span class="ias-toggle-chip__delta">+25 EIAS</span>
              </button>
            </IasTooltip>
          </div>
        </div>

        <!-- Slows & Debuffs -->
        <div v-if="hasDebuffs" class="ias-card">
          <div class="ias-card__head">
            <h3>{{ t("Замедления и дебаффы", "Slows & Debuffs") }}</h3>
          </div>

          <div class="ias-num-grid">
            <IasNumberField
              v-if="visibility.holyFreeze"
              :model-value="state.holyFreeze"
              :label="t('Священный холод', 'Holy Freeze')"
              :min="0"
              :max="IAS_LIMITS.MAX_SKILL_LEVEL"
              :unit="t('ур.', 'lvl')"
              :hint="
                t(
                  'Замедление ограничено -50 из-за эффективности охлаждения у игроков',
                  'Holy Freeze slow is capped to 50 due to chill effectiveness of 50 for players'
                )
              "
              :badge="formatSkillEias('HOLY_FREEZE', state.holyFreeze, true)"
              badge-tone="debuff"
              @update:model-value="setField('holyFreeze', $event)"
            />

            <IasNumberField
              v-if="visibility.slowedBy"
              :model-value="state.slowedBy"
              :label="t('Замедление цели', 'Slowed By')"
              :min="0"
              :max="IAS_LIMITS.MAX_SLOWED_BY"
              :step="5"
              unit="%"
              :hint="
                t(
                  'Замедление в PvP, ограничено 50%',
                  'Slows Target % in PvP, capped to 50'
                )
              "
              :badge="state.slowedBy > 0 ? `-${state.slowedBy} EIAS` : undefined"
              badge-tone="debuff"
              @update:model-value="setField('slowedBy', $event)"
            />
          </div>

          <div class="ias-chips-row">
            <button
              v-if="visibility.decrepify"
              type="button"
              class="ias-toggle-chip ias-toggle-chip--debuff"
              :aria-pressed="state.decrepify"
              @click="setField('decrepify', !state.decrepify)"
            >
              <UiIcon v-if="state.decrepify" name="check" :size="13" />
              <span>{{ t("Дряхлость (Decrepify)", "Decrepify") }}</span>
              <span class="ias-toggle-chip__delta">-50</span>
            </button>

            <button
              v-if="visibility.chilled"
              type="button"
              class="ias-toggle-chip ias-toggle-chip--debuff"
              :aria-pressed="state.chilled"
              @click="setField('chilled', !state.chilled)"
            >
              <UiIcon v-if="state.chilled" name="check" :size="13" />
              <span>{{ t("Охлаждение (Chilled)", "Chilled") }}</span>
              <span class="ias-toggle-chip__delta">-50</span>
            </button>

            <IasTooltip
              v-if="visibility.lethargy"
              :title="t('Печать: Вялость', 'Sigil: Lethargy')"
              :text="
                t(
                  'Замедление для PvP (-50 EIAS), также доступно через заряды.',
                  'Slow for PvP (-50 EIAS), also obtainable through charges.'
                )
              "
              plain
            >
              <button
                type="button"
                class="ias-toggle-chip ias-toggle-chip--debuff"
                :aria-pressed="state.lethargy"
                @click="setField('lethargy', !state.lethargy)"
              >
                <UiIcon v-if="state.lethargy" name="check" :size="13" />
                <span>{{ t("Печать: Вялость", "Sigil: Lethargy") }}</span>
                <span class="ias-toggle-chip__delta">-50</span>
              </button>
            </IasTooltip>
          </div>
        </div>
      </section>

      <!-- Breakpoints Output -->
      <section
        class="ias-results"
        :aria-label="t('Таблицы брейкпоинтов', 'Breakpoint tables')"
      >
        <div class="ias-summary-bar">
          <div class="ias-summary-identity">
            <img
              v-if="currentCharacter"
              :src="`${base}${currentCharacter.portrait}`"
              alt=""
              width="36"
              height="36"
              class="ias-summary-identity__avatar"
            />
            <div class="ias-summary-identity__text">
              <div class="ias-summary-identity__title">
                <span>{{ currentCharacter?.name[info.currentLang] }}</span>
                <span v-if="state.wereform !== IAS_WEREFORM.HUMAN" class="ias-form-tag">
                  {{ currentWereform?.name[info.currentLang] }}
                </span>
                <span class="ias-skill-tag">{{
                  currentSkill.label[info.currentLang]
                }}</span>
              </div>
              <div v-if="visibility.primaryWeapon" class="ias-summary-identity__weapons">
                <span>{{ state.primaryWeapon }} [{{ result.summary.primaryWsm }}]</span>
                <template v-if="result.summary.isDualWield">
                  <span class="ias-summary-identity__plus">+</span>
                  <span>
                    {{ state.secondaryWeapon }} [{{ result.summary.secondaryWsm }}]
                  </span>
                </template>
              </div>
            </div>
          </div>

          <div class="ias-kpi-row">
            <div class="ias-kpi">
              <span class="ias-kpi__label">
                <IasTooltip
                  title="SIAS (Skill IAS)"
                  :text="
                    t(
                      'Суммарная скорость атаки от навыков, аур и дебаффов (в единицах EIAS, без убывающей отдачи).',
                      'Combined attack speed from skills, auras, and slows (in EIAS, with no diminishing returns).'
                    )
                  "
                >
                  SIAS
                </IasTooltip>
              </span>
              <strong
                class="ias-kpi__value"
                :class="{
                  'ias-kpi__value--pos': result.summary.sias > 0,
                  'ias-kpi__value--neg': result.summary.sias < 0,
                }"
              >
                {{ formatSigned(result.summary.sias) }}
              </strong>
            </div>
            <div class="ias-kpi">
              <span class="ias-kpi__label">
                <IasTooltip
                  :title="t('Базовый EIAS', 'Base EIAS')"
                  :text="
                    t(
                      'Текущая эффективная скорость атаки с учётом SIAS, базовой скорости оружия (WSM) и фиксированного IAS.',
                      'Current Effective IAS from SIAS, weapon base speed (WSM), and any fixed IAS.'
                    )
                  "
                >
                  {{ t("Баз. EIAS", "Base EIAS") }}
                </IasTooltip>
              </span>
              <strong class="ias-kpi__value">
                {{ formatSigned(result.summary.baseEias) }}
              </strong>
            </div>
            <div class="ias-kpi">
              <span class="ias-kpi__label">
                <IasTooltip
                  :title="t('Лимит EIAS', 'EIAS Cap')"
                  :text="
                    t(
                      'Максимально допустимое EIAS для текущей формы: 75 в обычном облике и 150 в облике оборотня.',
                      'Maximum EIAS cap for the current form: 75 in human form and 150 in wereform.'
                    )
                  "
                >
                  {{ t("Лимит EIAS", "EIAS Cap") }}
                </IasTooltip>
              </span>
              <strong class="ias-kpi__value ias-kpi__value--accent">
                {{ result.summary.capEias }}
              </strong>
            </div>
          </div>
        </div>

        <div v-if="result.notices.length" class="ias-notices">
          <div
            v-for="notice in result.notices"
            :key="notice.id"
            class="ias-notice"
            :class="`ias-notice--${notice.tone}`"
          >
            {{ notice.text[info.currentLang] }}
          </div>
        </div>

        <div
          class="ias-tables-grid"
          :class="{ 'ias-tables-grid--single': result.tables.length === 1 }"
        >
          <article v-for="table in result.tables" :key="table.id" class="ias-table-card">
            <div class="ias-table-card__head">
              <div class="ias-table-card__titles">
                <h4>{{ table.title[info.currentLang] }}</h4>
                <p v-if="table.subtitle" class="ias-table-card__sub">
                  {{ table.subtitle[info.currentLang] }}
                </p>
              </div>
              <span class="ias-mini-pill">
                {{ formatBpCount(table.rows.length) }}
              </span>
            </div>

            <div class="ias-table-wrap">
              <table class="ias-table">
                <thead>
                  <tr>
                    <th>
                      <IasTooltip
                        :title="table.variableLabel[info.currentLang]"
                        :text="variableHeaderHint"
                      >
                        {{ table.variableLabel[info.currentLang] }}
                      </IasTooltip>
                    </th>
                    <th>
                      <IasTooltip
                        title="FPA — Frames Per Animation"
                        :text="
                          t(
                            'Длительность полной анимации в кадрах (в D2R 25 кадров = 1 сек). Для серийных навыков это длина всей анимации, а не одного удара.',
                            'Frames Per Animation (25 frames = 1 sec in D2R). For multi-hit/sequence skills this is the full animation, not a single hit.'
                          )
                        "
                      >
                        FPA
                      </IasTooltip>
                    </th>
                    <th v-if="tableHasRates(table)">
                      <IasTooltip
                        :title="t('Анимаций в секунду', 'Animations per second')"
                        :text="
                          t(
                            'Сколько полных анимаций выполняется за секунду (25 / FPA). Для обычных одиночных атак совпадает с числом ударов в секунду.',
                            'Full animations performed per second (25 / FPA). Equals attacks per second for single-hit attacks.'
                          )
                        "
                      >
                        {{ t("Аним/с", "Anim/s") }}
                      </IasTooltip>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="(row, rowIndex) in table.rows"
                    :key="`${table.id}-${rowIndex}-${row.value}`"
                    class="ias-table__row"
                    :class="{
                      'ias-table__row--pinned': pinnedRows[table.id] === rowIndex,
                      'ias-table__row--cap':
                        table.rows.length > 1 && rowIndex === table.rows.length - 1,
                    }"
                    @click="togglePinRow(table.id, rowIndex)"
                  >
                    <td class="ias-table__var">
                      <span>{{ formatTableValue(row.value) }}</span>
                      <span
                        v-if="table.rows.length > 1 && rowIndex === table.rows.length - 1"
                        class="ias-cap-badge"
                      >
                        MAX
                      </span>
                    </td>
                    <td class="ias-table__fpa">
                      <strong>{{ row.fpa }}</strong>
                    </td>
                    <td v-if="tableHasRates(table)" class="ias-table__rate">
                      <template v-if="row.rate !== null">
                        <div class="ias-rate-cell">
                          <span>{{ row.rate.toFixed(2) }}</span>
                          <span class="ias-rate-bar">
                            <span
                              class="ias-rate-bar__fill"
                              :style="{ width: `${ratePercent(table, row.rate)}%` }"
                            />
                          </span>
                        </div>
                      </template>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </article>
        </div>

        <p class="ias-footnote">
          {{
            t(
              "Нажмите на строку таблицы, чтобы выделить целевой брейкпоинт. Расчёт основан на формулах ",
              "Click any table row to highlight a target breakpoint. Calculations match "
            )
          }}
          <a :href="IAS_REPO_URL" target="_blank" rel="noopener noreferrer">
            Warren1001 IAS Calculator ({{ IAS_CALC_VERSION }}, {{ IAS_CALC_PATCH }}) </a
          >.
        </p>
      </section>
    </div>

    <TheFooter />
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from "vue";
import TheFooter from "@/components/TheFooter.vue";
import UiIcon from "@/components/ui/UiIcon.vue";
import UiSelect from "@/components/ui/UiSelect.vue";
import IasNumberField from "@/components/ias/IasNumberField.vue";
import IasTooltip from "@/components/ias/IasTooltip.vue";
import IasWeaponSelect from "@/components/ias/IasWeaponSelect.vue";
import {
  IAS_CALC_PATCH,
  IAS_CALC_VERSION,
  IAS_CHARACTER_MAP,
  IAS_CHARACTERS,
  IAS_LIMITS,
  IAS_REPO_URL,
  IAS_SKILL_MAP,
  IAS_SOURCE_URL,
  IAS_SPEED_SKILLS,
  IAS_TABLE_VARIABLES,
  IAS_WEREFORMS,
} from "@/shared/ias-data";
import {
  calculateIasResult,
  createDefaultIasState,
  createStateForCharacter,
  decodeIasLinkData,
  encodeIasLinkData,
  getAvailablePrimaryWeapons,
  getAvailableSecondaryWeapons,
  getAvailableSkills,
  getAvailableTableVariables,
  getIasVisibility,
  getSkillDef,
  isMercenary,
  normalizeIasState,
} from "@/utils/ias-calculator";
import { useInfoStore } from "@/store";
import { useText } from "@/composables/useText";
import {
  IAS_TABLE_VARIABLE,
  IAS_WEREFORM,
  type IasBreakpointTable,
  type IasCharacterId,
  type IasSkillName,
  type IasState,
  type IasTableVariableId,
  type IasWereformId,
} from "@/types/ias";

const info = useInfoStore();
const t = useText();
const base = import.meta.env.BASE_URL;

const state = ref<IasState>(createDefaultIasState());
const copied = ref(false);
const pinnedRows = reactive<Record<string, number | undefined>>({});
let copyTimer: number | undefined;

function applyPatch(patch: Partial<IasState>) {
  state.value = normalizeIasState({ ...state.value, ...patch });
  for (const key of Object.keys(pinnedRows)) delete pinnedRows[key];
}

function setCharacter(value: IasCharacterId) {
  if (value === state.value.character) return;
  state.value = createStateForCharacter(value);
  for (const key of Object.keys(pinnedRows)) delete pinnedRows[key];
}

function setWereform(value: IasWereformId) {
  applyPatch({ wereform: value });
}

function setSkill(value: IasSkillName) {
  applyPatch({ skill: value });
}

function setTableVariable(value: IasTableVariableId) {
  applyPatch({ tableVariable: value });
}

function setPrimaryWeapon(value: string) {
  applyPatch({ primaryWeapon: value });
}

function setSecondaryWeapon(value: string) {
  applyPatch({ secondaryWeapon: value });
}

function setField<K extends keyof IasState>(key: K, value: IasState[K]) {
  applyPatch({ [key]: value } as Pick<IasState, K>);
}

function resetState() {
  state.value = createDefaultIasState();
  for (const key of Object.keys(pinnedRows)) delete pinnedRows[key];
  if (window.location.hash.includes("?data=")) {
    window.history.replaceState(null, "", "#/ias");
  }
}

const visibility = computed(() => getIasVisibility(state.value));
const result = computed(() => calculateIasResult(state.value));

const currentCharacter = computed(() => IAS_CHARACTER_MAP.get(state.value.character));
const currentWereform = computed(() =>
  IAS_WEREFORMS.find((w) => w.id === state.value.wereform)
);
const currentSkill = computed(() => getSkillDef(state.value.skill));

const characterOptions = computed(() =>
  IAS_CHARACTERS.map((char) => ({
    value: char.id,
    label: char.name[info.currentLang],
  }))
);

const availableSkills = computed(() =>
  getAvailableSkills(state.value.character, state.value.wereform)
);

const oskillSet = computed(() => new Set<IasSkillName>(availableSkills.value.oskills));

const skillOptions = computed(() => {
  const { classSkills, oskills } = availableSkills.value;
  return [...classSkills, ...oskills].map((skillName) => ({
    value: skillName,
    label: IAS_SKILL_MAP.get(skillName)?.label[info.currentLang] ?? skillName,
  }));
});

const tableVariableOptions = computed(() => {
  const allowed = new Set(getAvailableTableVariables(state.value));
  return IAS_TABLE_VARIABLES.filter((v) => allowed.has(v.id)).map((v) => ({
    value: v.id,
    label: v.name[info.currentLang],
  }));
});

const primaryWeapons = computed(() =>
  getAvailablePrimaryWeapons(state.value.character, state.value.skill)
);

const secondaryWeapons = computed(() =>
  getAvailableSecondaryWeapons(state.value.character, state.value.skill)
);

const hasSpeedBuffs = computed(() => {
  const v = visibility.value;
  return (
    v.ias ||
    v.fanaticism ||
    v.burstOfSpeed ||
    v.werewolf ||
    v.maul ||
    v.frenzy ||
    v.purge ||
    v.cleave ||
    v.mirroredBlades ||
    v.markOfBear
  );
});

const hasDebuffs = computed(() => {
  const v = visibility.value;
  return v.holyFreeze || v.slowedBy || v.decrepify || v.chilled || v.lethargy;
});

const variableHeaderHint = computed(() => {
  switch (state.value.tableVariable) {
    case IAS_TABLE_VARIABLE.EIAS:
      return t(
        "Effective IAS — итоговая эффективная скорость атаки (с учётом WSM, навыков и убывающей отдачи от IAS).",
        "Effective IAS — net attack speed after WSM, skill bonuses, and diminishing returns."
      );
    case IAS_TABLE_VARIABLE.PRIMARY_WEAPON_IAS:
      return t(
        "Weapon IAS — скорость атаки именно на основном оружии (слот над перчатками), нужная для достижения брейкпоинта.",
        "Weapon IAS required on your primary (gloves-side) weapon to reach each breakpoint."
      );
    case IAS_TABLE_VARIABLE.SECONDARY_WEAPON_IAS:
      return t(
        "Weapon IAS — скорость атаки именно на дополнительном оружии (слот над сапогами), нужная для достижения брейкпоинта.",
        "Weapon IAS required on your secondary (boots-side) weapon to reach each breakpoint."
      );
    case IAS_TABLE_VARIABLE.IAS:
      return t(
        "Increased Attack Speed — суммарный % скорости атаки с экипировки, нужный для достижения брейкпоинта.",
        "Total gear Increased Attack Speed (%) required to reach each breakpoint."
      );
    default:
      return t(
        "Минимальный уровень выбранного навыка/ауры, необходимый для достижения брейкпоинта.",
        "Minimum level of the selected speed skill/aura required to reach each breakpoint."
      );
  }
});

function getCharacterPortrait(id: IasCharacterId): string {
  return IAS_CHARACTER_MAP.get(id)?.portrait ?? "images/planner/classes/amazon.png";
}

function formatSkillEias(
  key: keyof typeof IAS_SPEED_SKILLS,
  level: number,
  isNegative = false
): string | undefined {
  const value = IAS_SPEED_SKILLS[key].getEiasFromLevel(level);
  if (!value) return undefined;
  return `${isNegative ? "-" : "+"}${value} EIAS`;
}

function formatSigned(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function formatTableValue(value: number): string {
  const tv = state.value.tableVariable;
  if (
    tv === IAS_TABLE_VARIABLE.IAS ||
    tv === IAS_TABLE_VARIABLE.PRIMARY_WEAPON_IAS ||
    tv === IAS_TABLE_VARIABLE.SECONDARY_WEAPON_IAS
  ) {
    return `${value}%`;
  }
  return String(value);
}

function formatBpCount(count: number): string {
  if (info.currentLang === "en") return `${count} ${count === 1 ? "BP" : "BPs"}`;
  return `${count} брейкп.`;
}

function tableHasRates(table: IasBreakpointTable): boolean {
  return table.rows.some((r) => r.rate !== null);
}

function ratePercent(table: IasBreakpointTable, rate: number): number {
  const rates = table.rows.map((r) => r.rate).filter((v): v is number => v !== null);
  const maxRate = Math.max(...rates, 1);
  return Math.max(12, Math.min(100, Math.round((rate / maxRate) * 100)));
}

function togglePinRow(tableId: string, rowIndex: number) {
  pinnedRows[tableId] = pinnedRows[tableId] === rowIndex ? undefined : rowIndex;
}

async function copyShareLink() {
  const encoded = encodeIasLinkData(state.value);
  const url = `${window.location.origin}${window.location.pathname}#/ias?data=${encoded}`;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = url;
      textarea.style.position = "fixed";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    copied.value = true;
    window.clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copied.value = false;
    }, 2000);
  } catch {
    window.prompt(t("Скопируйте ссылку:", "Copy link:"), url);
  }
}

function loadInitialLinkData() {
  const hashQueryIndex = window.location.hash.indexOf("?");
  const hashParams =
    hashQueryIndex >= 0
      ? new URLSearchParams(window.location.hash.slice(hashQueryIndex + 1))
      : null;
  const searchParams = new URLSearchParams(window.location.search);
  const data = hashParams?.get("data") ?? searchParams.get("data");
  if (!data) return;
  const decoded = decodeIasLinkData(data);
  if (decoded) state.value = decoded;
}

onMounted(loadInitialLinkData);
</script>

<style scoped lang="scss">
.ias-page {
  max-width: 1460px;
  min-height: calc(100svh - 60px);
  padding: 20px 24px 0;
  margin: 0 auto;
}

.ias-hero {
  display: flex;
  flex-wrap: wrap;
  gap: 12px 18px;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 16px;
  margin-bottom: 18px;
  border-bottom: 1px solid #222d38;
}

.ias-hero__title-group {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
  align-items: center;
}

.ias-hero__title-group h2 {
  font-family: Diablo, serif;
  font-size: 20px;
  color: var(--color-title);
  letter-spacing: 1.4px;
}

.ias-hero__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.ias-chip {
  display: inline-flex;
  gap: 5px;
  align-items: center;
  padding: 3px 9px;
  font-size: 11px;
  font-weight: 500;
  border-radius: 999px;
}

.ias-chip--patch {
  color: #ffe866;
  background: rgb(255 232 102 / 10%);
  border: 1px solid rgb(255 232 102 / 28%);
}

.ias-chip--source {
  color: var(--color-muted);
  background: #141c24;
  border: 1px solid #263442;
  transition:
    color 0.15s ease,
    border-color 0.15s ease;
}

.ias-chip--source:hover {
  color: var(--color-title);
  border-color: #466178;
}

.ias-hero__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ias-action-btn {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  height: 34px;
  padding: 0 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-text);
  background: #161f28;
  border: 1px solid #2c3b49;
  border-radius: 7px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;
}

.ias-action-btn:hover {
  background: #1d2935;
  border-color: #4c667d;
}

.ias-action-btn--primary {
  color: #ffe866;
  background: rgb(255 232 102 / 10%);
  border-color: rgb(255 232 102 / 38%);
}

.ias-action-btn--primary:hover {
  color: #fff2a6;
  background: rgb(255 232 102 / 16%);
  border-color: #ffe866;
}

.ias-layout {
  display: grid;
  grid-template-columns: minmax(340px, 430px) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.ias-controls {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ias-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 15px 16px;
  background: linear-gradient(180deg, #131a22 0%, #0f151c 100%);
  border: 1px solid #23303d;
  border-radius: 11px;
  box-shadow: 0 8px 24px rgb(0 0 0 / 32%);
}

.ias-card__head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
}

.ias-card__head h3 {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-title);
  text-transform: uppercase;
  letter-spacing: 0.7px;
}

.ias-mini-pill {
  padding: 2px 7px;
  font-size: 10px;
  font-weight: 600;
  color: var(--color-accent);
  background: rgb(141 196 218 / 12%);
  border: 1px solid rgb(141 196 218 / 26%);
  border-radius: 999px;
}

.ias-field {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}

.ias-field-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.ias-field__label {
  display: flex;
  gap: 6px;
  align-items: baseline;
  font-size: 11px;
  color: var(--color-muted);
}

.ias-field__sub {
  font-size: 10px;
  color: #718496;
}

.ias-controls :deep(.ui-select__trigger) {
  min-height: 38px;
  padding: 6px 10px;
  font-size: 13px;
  background: #171f27;
  border: 1px solid #2d3b48;
  border-radius: 7px;
}

.ias-controls :deep(.ui-select__trigger:hover) {
  background: #1c2630;
  border-color: #4b6479;
}

.ias-char-option,
.ias-skill-option {
  display: flex;
  gap: 8px;
  align-items: center;
  min-width: 0;
}

.ias-char-option__img {
  flex-shrink: 0;
  width: 20px;
  height: 20px;
  object-fit: cover;
  border: 1px solid #354656;
  border-radius: 4px;
}

.ias-option-tag {
  flex-shrink: 0;
  padding: 1px 5px;
  margin-left: auto;
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  border-radius: 4px;
}

.ias-option-tag--merc {
  color: #93c5fd;
  background: rgb(59 130 246 / 15%);
}

.ias-option-tag--oskill {
  color: #d8b4fe;
  background: rgb(168 85 247 / 16%);
}

.ias-segmented {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 3px;
  background: #0c1117;
  border: 1px solid #24303c;
  border-radius: 8px;
}

.ias-segmented__btn {
  min-height: 30px;
  padding: 4px 6px;
  font-size: 11px;
  font-weight: 500;
  color: var(--color-muted);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 6px;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    border-color 0.15s ease;
}

.ias-segmented__btn:hover {
  color: var(--color-text);
  background: #172029;
  border-color: transparent;
}

.ias-segmented__btn[aria-pressed="true"] {
  color: #ffe866;
  background: rgb(255 232 102 / 12%);
  border-color: rgb(255 232 102 / 42%);
}

.ias-weapon-block {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ias-weapon-block--sep {
  padding-top: 12px;
  border-top: 1px solid #202c38;
}

.ias-toggle-row {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  color: var(--color-text);
  cursor: pointer;
}

.ias-toggle-row input {
  width: 15px;
  height: 15px;
  accent-color: #ffe866;
}

.ias-num-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.ias-chips-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  padding-top: 2px;
}

.ias-toggle-chip {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  min-height: 32px;
  padding: 5px 10px;
  font-size: 12px;
  color: var(--color-muted);
  background: #141c24;
  border: 1px solid #2a3744;
  border-radius: 999px;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;
}

.ias-toggle-chip:hover {
  color: var(--color-text);
  background: #1b2631;
  border-color: #465d73;
}

.ias-toggle-chip__delta {
  font-size: 10px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  opacity: 0.85;
}

.ias-toggle-chip--buff[aria-pressed="true"] {
  color: #6ee7b7;
  background: rgb(16 185 129 / 14%);
  border-color: rgb(16 185 129 / 45%);
}

.ias-toggle-chip--debuff[aria-pressed="true"] {
  color: #fda4af;
  background: rgb(244 63 94 / 14%);
  border-color: rgb(244 63 94 / 45%);
}

/* Results Column */
.ias-results {
  position: sticky;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.ias-summary-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 14px 20px;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: linear-gradient(135deg, #141d26 0%, #0e141b 100%);
  border: 1px solid #253443;
  border-radius: 11px;
}

.ias-summary-identity {
  display: flex;
  gap: 12px;
  align-items: center;
  min-width: 0;
}

.ias-summary-identity__avatar {
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  object-fit: cover;
  border: 1px solid #3c5064;
  border-radius: 8px;
}

.ias-summary-identity__text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.ias-summary-identity__title {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
  font-size: 14px;
  font-weight: 600;
  color: var(--color-title);
}

.ias-form-tag {
  padding: 1px 7px;
  font-size: 11px;
  font-weight: 500;
  color: #fcd34d;
  background: rgb(245 158 11 / 14%);
  border: 1px solid rgb(245 158 11 / 32%);
  border-radius: 5px;
}

.ias-skill-tag {
  padding: 1px 7px;
  font-size: 11px;
  font-weight: 500;
  color: #7dd3fc;
  background: rgb(56 189 248 / 12%);
  border: 1px solid rgb(56 189 248 / 28%);
  border-radius: 5px;
}

.ias-summary-identity__weapons {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.ias-summary-identity__plus {
  color: var(--color-accent);
}

.ias-kpi-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.ias-kpi {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 74px;
  padding: 6px 10px;
  background: #0c1117;
  border: 1px solid #222e3b;
  border-radius: 8px;
}

.ias-kpi__label {
  font-size: 10px;
  color: var(--color-muted);
  text-transform: uppercase;
  letter-spacing: 0.4px;
}

.ias-kpi__value {
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--color-text);
}

.ias-kpi__value--pos {
  color: #6ee7b7;
}

.ias-kpi__value--neg {
  color: #fda4af;
}

.ias-kpi__value--accent {
  color: #ffe866;
}

.ias-notices {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.ias-notice {
  padding: 10px 13px;
  font-size: 12px;
  line-height: 1.5;
  border-radius: 8px;
}

.ias-notice--info {
  color: #c9dfec;
  background: rgb(56 189 248 / 8%);
  border: 1px solid rgb(56 189 248 / 24%);
  border-left: 3px solid #38bdf8;
}

.ias-notice--warning {
  color: #fde68a;
  background: rgb(245 158 11 / 9%);
  border: 1px solid rgb(245 158 11 / 28%);
  border-left: 3px solid #f59e0b;
}

.ias-tables-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 14px;
  align-items: start;
}

.ias-tables-grid--single {
  grid-template-columns: minmax(0, 1fr);
}

.ias-table-card {
  overflow: hidden;
  background: #10161d;
  border: 1px solid #243240;
  border-radius: 11px;
  box-shadow: 0 10px 26px rgb(0 0 0 / 35%);
}

.ias-table-card__head {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: #151e27;
  border-bottom: 1px solid #23303d;
}

.ias-table-card__titles {
  min-width: 0;
}

.ias-table-card__titles h4 {
  font-size: 13px;
  font-weight: 600;
  color: var(--color-title);
}

.ias-table-card__sub {
  margin-top: 2px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--color-muted);
}

.ias-table-wrap {
  overflow-x: auto;
}

.ias-table {
  width: 100%;
  font-variant-numeric: tabular-nums;
  border-collapse: collapse;
}

.ias-table th {
  padding: 9px 14px;
  font-size: 11px;
  font-weight: 600;
  color: var(--color-muted);
  text-align: left;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  background: #121922;
  border-bottom: 1px solid #22303d;
}

.ias-table td {
  padding: 9px 14px;
  font-size: 13px;
  border-bottom: 1px solid rgb(35 48 61 / 65%);
}

.ias-table tbody tr:last-child td {
  border-bottom: 0;
}

.ias-table__row {
  cursor: pointer;
  transition: background-color 0.12s ease;
}

.ias-table__row:nth-child(even) {
  background: rgb(255 255 255 / 1.5%);
}

.ias-table__row:hover {
  background: rgb(141 196 218 / 8%);
}

.ias-table__row--cap {
  background: rgb(16 185 129 / 6%);
}

.ias-table__row--pinned,
.ias-table__row--pinned:hover {
  background: rgb(255 232 102 / 14%);
}

.ias-table__row--pinned td {
  color: #ffe866;
}

.ias-table__var {
  display: flex;
  gap: 8px;
  align-items: center;
  font-weight: 600;
  color: var(--color-text);
}

.ias-cap-badge {
  padding: 1px 5px;
  font-size: 9px;
  font-weight: 700;
  color: #6ee7b7;
  letter-spacing: 0.4px;
  background: rgb(16 185 129 / 15%);
  border: 1px solid rgb(16 185 129 / 35%);
  border-radius: 4px;
}

.ias-table__fpa strong {
  font-size: 14px;
  font-weight: 600;
  color: #e6f2f8;
}

.ias-table__row--pinned .ias-table__fpa strong {
  color: #ffe866;
}

.ias-rate-cell {
  display: flex;
  gap: 10px;
  align-items: center;
  font-size: 12px;
  color: var(--color-muted);
}

.ias-rate-bar {
  position: relative;
  flex: 1;
  min-width: 48px;
  max-width: 96px;
  height: 5px;
  overflow: hidden;
  background: #1b2530;
  border-radius: 999px;
}

.ias-rate-bar__fill {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #38bdf8, #6ee7b7);
  border-radius: 999px;
}

.ias-footnote {
  font-size: 11px;
  color: #788b9c;
}

.ias-footnote a {
  color: var(--color-accent);
  text-decoration: underline dotted rgb(141 196 218 / 45%);
  text-underline-offset: 3px;
}

.ias-footnote a:hover {
  color: var(--color-title);
}

:global(.ias-select-dropdown) {
  background: #131a21;
  border: 1px solid #354758;
  border-radius: 9px;
  box-shadow: 0 18px 40px rgb(0 0 0 / 65%);
}

@media (max-width: 960px) {
  .ias-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .ias-results {
    position: static;
  }

  .ias-tables-grid--single {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 600px) {
  .ias-page {
    padding: 14px 12px 0;
  }

  .ias-field-row,
  .ias-num-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
