import asyncio
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
from langchain_core.messages import HumanMessage
import importlib
rn=importlib.import_module("src.domains.agents.nodes.response_node")
from src.domains.agents.services.query_analyzer_service import get_query_analyzer_service

async def main():
    cases=0
    for language in ['zh-CN','en','fr','de','es','it']:
        for object_form in [False,True]:
            qi=get_query_analyzer_service()._create_fallback_intelligence('create synthetic task',language,error=ValueError('synthetic failure'))
            mechanisms=qi.intelligent_mechanisms
            state={'messages':[HumanMessage(content='create synthetic task')],'user_language':language,
                   'query_intelligence':json.loads(json.dumps({'intelligent_mechanisms':mechanisms}))}
            if object_form: state['_query_intelligence_obj']=SimpleNamespace(intelligent_mechanisms=mechanisms)
            with patch.object(rn,'guard_sms_state',AsyncMock(side_effect=lambda s:s)), patch.object(rn,'get_llm',side_effect=AssertionError('model must not be called')), patch.object(rn,'track_state_updates'):
                result=await rn.response_node(state,{'metadata':{'run_id':'e04-offline'}})
            assert len(result['messages'])==1 and result['messages'][0].content
            assert result['messages'][0].type=='ai'
            cases+=1
    # A valid conversation must still reach the normal response path.
    with patch.object(rn,'guard_sms_state',AsyncMock(side_effect=lambda s:s)), patch.object(rn,'_resolve_turn_preamble',side_effect=RuntimeError('normal-path-sentinel')) as normal, patch.object(rn,'_response_error_fallback',return_value={'normal_path':True}):
        result=await rn.response_node({'messages':[HumanMessage(content='hello')],'query_intelligence':{'intelligent_mechanisms':{}}},{'metadata':{'run_id':'e04-normal'}})
        assert result=={'normal_path':True};normal.assert_called_once()
    print(json.dumps({'passed':cases+1,'model_calls':0,'cases':'6 languages x object/dict failure + normal conversation path'}))
asyncio.run(main())
