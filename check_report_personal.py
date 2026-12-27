"""Exercise personal report writes with no live account or database."""
from contextlib import contextmanager
from copy import deepcopy
import unittest
from unittest.mock import patch

import slg_local as app
from mail_config import Problem


class Fixture:
    def __init__(self):
        teams=app.empty_teams()
        teams[0]=dict(members=[None,10101,10102],level=40,shape=15503,troop=1000)
        self.pool=dict(teams=teams,heroes={'10101':40,'10102':40},training={},items={'11511':5,'11512':1},
                       research={'1':3,'2':9},equipment={'10101':[11511,None]},treasureQuality={},treasureStars={})
        self.writes=0

    @contextmanager
    def transaction(self):
        old=deepcopy(self.pool)
        try:yield
        except Exception:
            self.pool=old
            raise

    def personal(self,db,uid,lock):
        assert lock and uid==17 and db is self
        return deepcopy(self.pool),{'10101':'甲','10102':'乙'}

    def execute(self,sql,args=None):
        if sql.startswith('SELECT id,(body'):return [(10101,4,'甲'),(10102,4,'乙')]
        if sql.startswith('SELECT id,jsonb_array_length'):return [(11511,10),(11512,10)]
        if sql.startswith('SELECT id FROM heroes'):return [(10101,),(10102,)]
        assert sql.startswith('UPDATE players SET ') and args[-1]==17,sql
        self.writes+=1
        if 'names=%s' in sql:
            self.pool.update(teams=args[1].obj,items=args[2].obj,training=args[3].obj)
        elif 'treasure_stars=%s' in sql:self.pool['treasureStars']=args[0].obj
        elif 'equipment=%s' in sql:self.pool['equipment']=args[0].obj
        elif 'research=%s' in sql:self.pool['research']=args[0].obj
        else:raise AssertionError(sql)


class TestReportPersonal(unittest.TestCase):
    def setUp(self):
        self.db=Fixture()
        self.enterContext(patch.object(app,'personal',self.db.personal))
        team=deepcopy(self.db.pool['teams'][0])
        self.req=dict(kind='reportPersonal',index=0,team=team,
                      changes={'teams':{'0':dict(team,members=[None,10102,10101],troop=4000)},
                               'training':{'10101':dict(stars=2,tier=4,points=[20,0,0,0])},
                               'research':{'1':0},'items':{'11511':8},'treasureStars':{'i11511':2}},
                      expected={'teams':{'0':team},'training':{'10101':None},'research':{'1':3},
                                'items':{'11511':5},'treasureStars':{'i11511':None}})

    def test_update(self):
        pool=app.change_pool(self.db,self.req,17)
        self.assertEqual(pool['teams'][0]['members'],[None,10102,10101])
        self.assertEqual(pool['teams'][0]['troop'],4000)
        self.assertEqual(pool['training']['10101']['stars'],2)
        self.assertEqual(pool['items'],{'11511':8,'11512':1})
        self.assertEqual(pool['research'],{'1':0,'2':9})
        self.assertEqual(pool['treasureStars'],{'i11511':2})

    def test_stale_and_unowned(self):
        self.req['expected']['research']['1']=4
        with self.assertRaises(Problem):app.change_pool(self.db,self.req,17)
        self.req['expected']['research']['1']=3
        self.req['expected']['items']['11512']=1
        self.req['changes']['items']['11512']=9
        with self.assertRaises(Problem):app.change_pool(self.db,self.req,17)
        self.assertEqual(self.db.writes,0)

    def test_late_validation_rolls_back(self):
        original=deepcopy(self.db.pool)
        self.req['changes']['treasureStars']['i11511']=99
        with self.assertRaises(Problem):app.change_pool(self.db,self.req,17)
        self.assertGreater(self.db.writes,0)
        self.assertEqual(self.db.pool,original)


if __name__=='__main__':unittest.main()
