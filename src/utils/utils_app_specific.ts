import { utils, TableData } from "@/standard_ui/standard_ui";
import { GameStats } from "@/types";

function getTableDataHighScores(pGameStatsLocal?: GameStats) : TableData
{
    function numToStr(pNum : number) : string
    {
        return pNum >= 0 ? utils.intToCommaSeparatedString(pNum) : "-";
    }

    return {
        orderColumns: [ "title", "score", "lines", "user" ],
        header: new Map<string, string>([ [ "title", "RECORD" ], [ "score", "SCORE" ], [ "lines", "LINES" ], [ "user", "USER"] ]),
        content:
        {
            orderRows: [ "highScoreGlobal", "highScoreLocal" ],
            rows: new Map<string, Map<string, string>>(
                [
                    [ 
                        "highScoreLocal", 
                        new Map<string, string>([ 
                            [ "title", "Local" ], [ "score", numToStr(pGameStatsLocal?.score || -1) ], 
                            [ "lines", numToStr(pGameStatsLocal?.lines || -1) ], 
                            [ "user",  pGameStatsLocal?.user ? pGameStatsLocal.user : "-" ] 
                        ]) 
                    ],
                ]
            )
        }
    }
}

export { getTableDataHighScores };