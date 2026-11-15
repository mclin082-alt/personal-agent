/**
 * Data notice shown on the sign-up form (ADR 0029). Product text, in Chinese.
 * When the text changes in substance, bump DATA_NOTICE_VERSION in @pa/domain.
 */
export function DataNotice({ contact, checkbox = true }: { contact: string | null; checkbox?: boolean }) {
  return (
    <div className="data-notice small">
      <p>
        <strong>使用前请读一下：</strong>这是个人开发的测试版，可能出错，重要的截止时间请自己再核对一次。
      </p>
      <details>
        <summary>我们怎么处理你的数据</summary>
        <ul>
          <li>
            <strong>保存什么：</strong>
            你的手机号或邮箱（只用来登录，不会发短信）、加密后的密码，以及你发来的文字、图片、PDF，和由此生成的任务、日程、目标与记忆。
          </li>
          <li>
            <strong>谁会处理：</strong>
            服务器在阿里云香港。为了理解你的消息，内容会发给阿里云百炼上的大模型；联网搜索时，搜索词会发给
            DeepSeek。发给它们的内容不带你的账号信息。
          </li>
          <li>
            <strong>不做什么：</strong>不出售数据，不用于广告，不会以你的名义联系任何人。
          </li>
          <li>
            <strong>请不要上传：</strong>身份证、银行卡、密码、验证码等敏感信息。
          </li>
          <li>
            <strong>删除：</strong>
            目前还没有自助删除。{contact ? `联系 ${contact} ` : '在小红书群里或私信联系我们'}
            ，我们会删除你的账号和全部数据；备份大约一周后自动删除。
          </li>
          <li>
            <strong>不注册试用：</strong>
            试用时发来的内容同样保存；7 天内没有注册，会连同试用记录一起自动删除。
          </li>
          <li>
            <strong>用量：</strong>测试期间免费，每天和每周有使用上限，到时间会自动恢复。
          </li>
        </ul>
      </details>
      {checkbox && (
        <label className="checkbox">
          <input type="checkbox" name="dataNotice" required />
          我已阅读并同意以上说明
        </label>
      )}
    </div>
  );
}
