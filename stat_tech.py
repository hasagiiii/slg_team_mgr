"""Account-wide flat bonuses from prestige_technology_cfg / prestige_tec_lv_cfg, APK 1.0.7.0."""

# Buff type 13 uses fixed-point values (20,000 = 2 attribute points).
RULES = {
    '65092': {'name': '雄杰', 'stat': '武力'},
    '65093': {'name': '卓策', 'stat': '智力'},
    '65102': {'name': '韬锋', 'stat': '统率'},
    '65103': {'name': '兵机', 'stat': '先攻'},
}
for rule in RULES.values():
    rule.update(maxLv=10, perLevel=2)


def bonuses(research):
    return {rule['stat']: research.get(key, 0) * rule['perLevel'] for key, rule in RULES.items()}
