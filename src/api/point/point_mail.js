import request from '../index';

export const mailAPI = {
    // 寄送點數對帳單給指定會員
    // custId：會員 ID，days：查詢天數（7 / 30 / 90）
    sendPointsStatement: (custId, days) =>
        request.post(`/mail/points-statement/${custId}?days=${days}`)
}