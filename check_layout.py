"""Offline checks for formation saves; no player account or database needed."""
import unittest

import slg_local as app
from mail_config import Problem


class FormationCells(unittest.TestCase):
    def validate(self, **layout):
        team = dict(members=[10101, 10102, 10103], level=40, **layout)
        pool = dict(heroes=dict.fromkeys(map(str, team['members']), 1),
                    teams=[team] + [dict(members=[], level=1) for _ in range(4)])
        app.assign_levels(pool)
        return app.team_ai.order_context(pool, 1)[0]

    def test_every_slot_can_reach_every_visible_cell(self):
        for key, board in app.ARMY['boards'].items():
            for j in range(3):
                for p, tile in enumerate(''.join(board['matrix'])):
                    if tile == '0':
                        continue
                    with self.subTest(shape=key, slot=j, cell=p):
                        cells = board['eyes'].copy()
                        if p in cells:
                            cells[cells.index(p)] = cells[j]
                        cells[j] = p
                        layout = self.validate(shape=int(key), cells=cells)
                        if tile == '1':
                            self.assertEqual(layout['阵眼依次'][j], f'阵台 {p+1}')
                            self.assertEqual(layout['位置依次'][j][1], '无阵眼加成')
                        else:
                            order = [board['eyes'].index(k) for k in cells]
                            legacy = self.validate(shape=int(key), positions=order)
                            self.assertEqual(layout['位置依次'], legacy['位置依次'])
                            self.assertEqual(layout['阵眼依次'], legacy['阵眼依次'])

    def test_reject_invalid_cells(self):
        for cells in (None, [], [29, 31], [29, 29, 33], [True, 31, 33],
                      [0, 31, 33], [-1, 31, 33], [72, 31, 33], ['19', 31, 33]):
            with self.subTest(cells=cells), self.assertRaises(Problem):
                self.validate(cells=cells)

    def test_stone_cannot_cover_a_hero(self):
        # A three-cell stone on the top horizontal strip of 一字阵.
        stones = {'16307': 22}
        self.validate(stones=stones, cells=[19, 31, 33])
        for p in (22, 23, 24):
            with self.subTest(cell=p), self.assertRaises(Problem):
                self.validate(stones=stones, cells=[p, 31, 33])


if __name__ == '__main__':
    unittest.main()
